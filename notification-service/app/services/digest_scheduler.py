"""08:00 AM Asia/Ho_Chi_Minh Morning Job Alert Digest Scheduler (Producer).

Reads precomputed Top recommendations from ``recommendation_results`` using
keyset pagination (no OFFSET, no pgvector compute at 08:00 AM), excludes jobs
already sent within the cooldown window, and publishes compact fan-out events
to Kafka topic ``jobmatch.notification-events``.
"""

from __future__ import annotations

import asyncio
import json
import logging
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from aiokafka import AIOKafkaProducer
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.session import SessionLocal

logger = logging.getLogger(__name__)

_DIGEST_LOCK_ID = 82030800


def _resolve_tz(tz_name: str):
    try:
        return ZoneInfo(tz_name)
    except (ZoneInfoNotFoundError, ModuleNotFoundError):
        if tz_name == "Asia/Ho_Chi_Minh":
            return timezone(timedelta(hours=7))
        return timezone.utc


def seconds_until_next_run(
    *,
    hour: int,
    minute: int,
    tz_name: str,
    now_utc: datetime | None = None,
) -> float:
    tz = _resolve_tz(tz_name)
    current = (now_utc or datetime.now(tz)).astimezone(tz)
    target = current.replace(hour=hour, minute=minute, second=0, microsecond=0)
    if target <= current:
        target = target + timedelta(days=1)
    return max(1.0, (target - current).total_seconds())


async def dispatch_morning_job_alert_digests(
    db: AsyncSession,
    producer: AIOKafkaProducer,
    *,
    digest_date: str | None = None,
) -> dict[str, Any]:
    """Keyset-scan eligible candidates & fan out DAILY_JOB_ALERT_DIGEST tasks to Kafka."""
    tz = _resolve_tz(settings.digest_timezone)
    local_today = datetime.now(tz).date()
    effective_date = digest_date or local_today.isoformat()
    cooldown_cutoff = datetime.now(timezone.utc) - timedelta(days=settings.digest_cooldown_days)

    cursor_cid: UUID | None = None
    candidates_dispatched = 0
    chunks_scanned = 0

    while True:
        chunk_rows = await _fetch_digest_candidate_chunk(
            db=db,
            cursor_cid=cursor_cid,
            limit=settings.digest_chunk_size,
        )
        if not chunk_rows:
            break

        chunks_scanned += 1
        cursor_cid = chunk_rows[-1]["candidate_id"]
        cids = [r["candidate_id"] for r in chunk_rows]
        user_by_cid = {r["candidate_id"]: r for r in chunk_rows}

        top_recs = await _fetch_unsent_recommendations_for_chunk(
            db=db,
            candidate_ids=cids,
            cooldown_cutoff=cooldown_cutoff,
            default_min_score=settings.digest_min_score,
            per_candidate_limit=settings.digest_top_jobs_per_email,
        )

        for cid, jobs_list in top_recs.items():
            if not jobs_list:
                continue
            meta = user_by_cid[cid]
            freq = str(meta.get("job_alert_frequency") or "DAILY").upper()
            # Simple weekly filter: send WEEKLY digests only on Monday (weekday == 0)
            if freq == "WEEKLY" and local_today.weekday() != 0:
                continue

            event_payload = {
                "event_type": "DAILY_JOB_ALERT_DIGEST",
                "user_id": str(meta["user_id"]),
                "candidate_id": str(cid),
                "digest_date": effective_date,
                "jobs": jobs_list,
            }
            await producer.send_and_wait(
                settings.kafka_topic_notification_events,
                key=str(meta["user_id"]).encode("utf-8"),
                value=json.dumps(event_payload).encode("utf-8"),
            )
            candidates_dispatched += 1

    logger.info(
        "[DigestScheduler] Dispatched %d job alert digest tasks across %d chunks (date=%s).",
        candidates_dispatched,
        chunks_scanned,
        effective_date,
    )
    return {
        "status": "completed",
        "digest_date": effective_date,
        "candidates_dispatched": candidates_dispatched,
    }


async def _fetch_digest_candidate_chunk(
    *,
    db: AsyncSession,
    cursor_cid: UUID | None,
    limit: int,
) -> list[dict[str, Any]]:
    sql = text(
        """
        SELECT cp.id AS candidate_id,
               u.id AS user_id,
               COALESCE(unp.job_alert_frequency, 'DAILY') AS job_alert_frequency
        FROM candidate_profiles cp
        JOIN users u ON cp.user_id = u.id
        LEFT JOIN user_notification_preferences unp ON unp.user_id = u.id
        WHERE u.is_active = true
          AND COALESCE(unp.email_job_alerts, true) = true
          AND COALESCE(unp.email_bounced, false) = false
          AND COALESCE(unp.job_alert_frequency, 'DAILY') != 'OFF'
          AND (:cursor_cid IS NULL OR cp.id > :cursor_cid)
          AND EXISTS (
              SELECT 1 FROM recommendation_results rr WHERE rr.candidate_id = cp.id
          )
        ORDER BY cp.id ASC
        LIMIT :limit
        """
    )
    res = await db.execute(sql, {"cursor_cid": cursor_cid, "limit": limit})
    return [dict(r) for r in res.mappings().all()]


async def _fetch_unsent_recommendations_for_chunk(
    *,
    db: AsyncSession,
    candidate_ids: list[UUID],
    cooldown_cutoff: datetime,
    default_min_score: float,
    per_candidate_limit: int,
) -> dict[UUID, list[dict[str, Any]]]:
    sql = text(
        """
        WITH ranked AS (
            SELECT r.candidate_id,
                   r.job_id,
                   r.score,
                   ROW_NUMBER() OVER (
                       PARTITION BY r.candidate_id
                       ORDER BY r.score DESC, r.updated_at DESC
                   ) AS rn
            FROM recommendation_results r
            JOIN candidate_profiles cp ON r.candidate_id = cp.id
            JOIN jobs j ON r.job_id = j.id
            LEFT JOIN user_notification_preferences unp ON unp.user_id = cp.user_id
            LEFT JOIN job_alert_sent_history h
              ON h.candidate_id = r.candidate_id AND h.job_id = r.job_id
            WHERE r.candidate_id = ANY(:cids)
              AND j.is_active = true
              AND j.job_status = 'PUBLISHED'
              AND (j.closes_on IS NULL OR j.closes_on >= CURRENT_DATE)
              AND r.score >= COALESCE(unp.min_match_score, :default_min_score)
              AND (h.last_sent_at IS NULL OR h.last_sent_at < :cooldown_cutoff)
              AND NOT EXISTS (
                  SELECT 1 FROM applications a
                  WHERE a.candidate_id = r.candidate_id AND a.job_id = r.job_id
              )
        )
        SELECT candidate_id, job_id, score
        FROM ranked
        WHERE rn <= :per_limit
        ORDER BY candidate_id, rn
        """
    )
    res = await db.execute(
        sql,
        {
            "cids": candidate_ids,
            "default_min_score": default_min_score,
            "cooldown_cutoff": cooldown_cutoff,
            "per_limit": per_candidate_limit,
        },
    )
    grouped: dict[UUID, list[dict[str, Any]]] = defaultdict(list)
    for row in res.mappings().all():
        grouped[row["candidate_id"]].append(
            {"job_id": str(row["job_id"]), "score": float(row["score"])}
        )
    return dict(grouped)


async def run_digest_once(producer: AIOKafkaProducer, *, digest_date: str | None = None) -> dict[str, Any]:
    async with SessionLocal() as db:
        lock_res = await db.execute(
            text("SELECT pg_try_advisory_lock(:lock_id)"),
            {"lock_id": _DIGEST_LOCK_ID},
        )
        if not bool(lock_res.scalar()):
            logger.info("[DigestScheduler] Another replica holds digest lock — skipping.")
            return {"status": "skipped_locked"}
        try:
            return await dispatch_morning_job_alert_digests(db, producer, digest_date=digest_date)
        finally:
            try:
                await db.execute(
                    text("SELECT pg_advisory_unlock(:lock_id)"),
                    {"lock_id": _DIGEST_LOCK_ID},
                )
            except Exception:
                pass


async def morning_digest_scheduler_loop(producer: AIOKafkaProducer) -> None:
    if not settings.enable_digest_scheduler:
        logger.info("[DigestScheduler] Disabled via configuration.")
        return
    logger.info(
        "[DigestScheduler] Active (%02d:%02d %s).",
        settings.digest_cron_hour,
        settings.digest_cron_minute,
        settings.digest_timezone,
    )
    while True:
        wait_secs = seconds_until_next_run(
            hour=settings.digest_cron_hour,
            minute=settings.digest_cron_minute,
            tz_name=settings.digest_timezone,
        )
        try:
            await asyncio.sleep(wait_secs)
            await run_digest_once(producer)
        except asyncio.CancelledError:
            logger.info("[DigestScheduler] Shutdown requested.")
            break
        except Exception as exc:
            logger.exception("[DigestScheduler] Error during morning digest run: %s", exc)
            await asyncio.sleep(60)
