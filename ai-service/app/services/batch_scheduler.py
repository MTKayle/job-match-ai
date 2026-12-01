"""Nightly Cron Scheduler for FastMatch Batch Recommendations (02:00 AM Asia/Ho_Chi_Minh).

Uses a PostgreSQL session advisory lock so multi-replica deployments run the
nightly job exactly once without duplicating DB load.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import text

from app.core.config import settings
from app.db.session import SessionLocal
from app.services.recommendation_batch_service import run_batch_recommendation_refresh

logger = logging.getLogger(__name__)

# Stable 64-bit advisory lock ID for nightly FastMatch batch
_NIGHTLY_RECO_LOCK_ID = 82010200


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
    """Compute seconds remaining until the next target local wall-clock occurrence."""
    tz = _resolve_tz(tz_name)
    current = (now_utc or datetime.now(tz)).astimezone(tz)
    target = current.replace(hour=hour, minute=minute, second=0, microsecond=0)
    if target <= current:
        target = target + timedelta(days=1)
    return max(1.0, (target - current).total_seconds())


async def run_nightly_batch_once() -> dict[str, object]:
    """Acquire Postgres advisory lock and execute one nightly recommendation batch."""
    async with SessionLocal() as db:
        lock_res = await db.execute(
            text("SELECT pg_try_advisory_lock(:lock_id)"),
            {"lock_id": _NIGHTLY_RECO_LOCK_ID},
        )
        acquired = bool(lock_res.scalar())
        if not acquired:
            logger.info("[BatchScheduler] Another replica holds the nightly lock — skipping run.")
            return {"status": "skipped_locked"}

        try:
            return await run_batch_recommendation_refresh(db)
        finally:
            try:
                await db.execute(
                    text("SELECT pg_advisory_unlock(:lock_id)"),
                    {"lock_id": _NIGHTLY_RECO_LOCK_ID},
                )
            except Exception as exc:
                logger.debug("[BatchScheduler] Failed releasing advisory lock cleanly: %s", exc)


async def nightly_recommendation_scheduler_loop() -> None:
    """Background asyncio loop triggering FastMatch batch daily at configured VN hour."""
    if not settings.enable_batch_reco_scheduler:
        logger.info("[BatchScheduler] Nightly FastMatch scheduler disabled via configuration.")
        return

    logger.info(
        "[BatchScheduler] Nightly FastMatch scheduler active (%02d:%02d %s).",
        settings.batch_reco_cron_hour,
        settings.batch_reco_cron_minute,
        settings.batch_reco_timezone,
    )
    while True:
        wait_secs = seconds_until_next_run(
            hour=settings.batch_reco_cron_hour,
            minute=settings.batch_reco_cron_minute,
            tz_name=settings.batch_reco_timezone,
        )
        logger.info("[BatchScheduler] Next FastMatch batch run in %.0f seconds.", wait_secs)
        try:
            await asyncio.sleep(wait_secs)
            await run_nightly_batch_once()
        except asyncio.CancelledError:
            logger.info("[BatchScheduler] Shutdown requested — stopping scheduler.")
            break
        except Exception as exc:
            logger.exception("[BatchScheduler] Unhandled error in nightly batch run: %s", exc)
            await asyncio.sleep(60)
