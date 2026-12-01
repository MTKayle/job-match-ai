"""Offline Batch Recommendation Service (Cron / Scheduled Worker + Candidate Refresh).

Computes deterministic multi-section FastMatch recommendations (NO LLM calls)
from existing pgvector embeddings (``candidate_profile_embeddings`` & ``job_embeddings``)
and persists Top-K results into ``recommendation_results`` for:
  1. Direct paginated PostgreSQL reads by Java backend (tab Recommended Jobs).
  2. Scheduled 08:00 AM Job Alert Digest emails via ``notification-service``.

Key Optimizations:
  - Single-query preload of active open job embeddings (``PUBLISHED``, ``is_active``,
    ``ai_processing_status = 'COMPLETED'``, not expired on ``closes_on``).
  - Pre-normalized vector dot products across FastMatch weighted sections in RAM.
  - Chunked candidate fetch (no N+1 per-candidate roundtrips) + exclusion of
    already-applied jobs in ``applications``.
  - Bulk upsert into ``recommendation_results`` with ``updated_at`` and ``batch_date``.
"""

from __future__ import annotations

import json
import logging
import math
import time
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Any
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.match_calculator import _CORE_CANDIDATE_SECTIONS, _SECTION_WEIGHTS
from app.core.config import settings

logger = logging.getLogger(__name__)

_JOB_TARGET_SECTIONS: tuple[str, ...] = tuple(sorted({j for (_, j) in _SECTION_WEIGHTS}))
_CAND_TARGET_SECTIONS: tuple[str, ...] = tuple(sorted({c for (c, _) in _SECTION_WEIGHTS}))


def _parse_vector(raw: Any) -> tuple[float, ...] | None:
    """Parse pgvector text/list representation into an L2-normalized tuple of floats."""
    if raw is None:
        return None
    if isinstance(raw, (list, tuple)):
        vals = [float(x) for x in raw]
    elif isinstance(raw, str):
        cleaned = raw.strip()
        if cleaned.startswith("[") and cleaned.endswith("]"):
            cleaned = cleaned[1:-1]
        if not cleaned:
            return None
        vals = [float(x) for x in cleaned.split(",")]
    else:
        return None

    norm_sq = sum(v * v for v in vals)
    if norm_sq <= 0.0:
        return None
    inv_norm = 1.0 / math.sqrt(norm_sq)
    return tuple(v * inv_norm for v in vals)


def compute_fast_match_score_from_vectors(
    candidate_vecs: dict[str, tuple[float, ...]],
    job_vecs: dict[str, tuple[float, ...]],
) -> float:
    """Compute weighted multi-section FastMatch cosine similarity using pre-normalized vectors."""
    weighted_sum = 0.0
    weight_total = 0.0

    for (c_sec, j_sec), weight in _SECTION_WEIGHTS.items():
        c_vec = candidate_vecs.get(c_sec)
        if c_vec is None:
            if c_sec in _CORE_CANDIDATE_SECTIONS:
                weight_total += weight
            continue

        j_vec = job_vecs.get(j_sec)
        if j_vec is None or len(c_vec) != len(j_vec):
            continue

        sim = sum(a * b for a, b in zip(c_vec, j_vec))
        sim = max(0.0, min(1.0, sim))
        weighted_sum += sim * weight
        weight_total += weight

    if weight_total <= 0.0:
        return 0.0
    return round(weighted_sum / weight_total, 4)


async def run_batch_recommendation_refresh(
    db: AsyncSession,
    *,
    days_active: int | None = None,
    top_k: int | None = None,
    batch_size: int | None = None,
    min_score: float | None = None,
    incremental: bool = True,
    lookback_hours: int | None = None,
    job_max_age_days: int | None = None,
) -> dict[str, Any]:
    """Execute offline batch FastMatch recommendation refresh for active candidates.

    - Always purges closed, expired, applied, and >60-day-old jobs from ``recommendation_results``.
    - When ``incremental=True`` (default for 02:00 AM cron):
      * Existing active candidates only scan jobs created/updated in the last ~26 hours
        and insert up to ``top_k`` (default 100/day) matching jobs with ``score >= min_score`` (default 0.55).
        Valid <60d matches from previous days remain available for paginated UI browsing.
      * Brand-new candidates (with no existing recommendations or recently updated profile)
        backfill against open jobs from the last 60 days (max ``top_k`` = 100).
    - When ``incremental=False``: full rebuild across all open jobs from the last 60 days.
    """
    start_time = time.perf_counter()
    target_days = (
        days_active
        if (days_active is not None and days_active > 0)
        else settings.batch_reco_days_active
    )
    k = top_k if (top_k is not None and top_k > 0) else settings.batch_reco_top_k
    chunk_size = (
        batch_size
        if (batch_size is not None and batch_size > 0)
        else settings.batch_reco_candidate_batch_size
    )
    threshold = (
        min_score
        if (min_score is not None and min_score >= 0.0)
        else settings.batch_reco_min_score
    )
    max_age_days = (
        job_max_age_days
        if (job_max_age_days is not None and job_max_age_days > 0)
        else settings.batch_reco_job_max_age_days
    )
    inc_hours = (
        lookback_hours
        if (lookback_hours is not None and lookback_hours > 0)
        else settings.batch_reco_incremental_hours
    )

    now = datetime.now(timezone.utc)
    batch_date = now.date()
    cutoff_date = now - timedelta(days=target_days)
    job_max_age_cutoff = now - timedelta(days=max_age_days)
    incremental_since = now - timedelta(hours=inc_hours)

    logger.info(
        "[BatchReco] Starting FastMatch refresh (incremental=%s, lookback=%dh, job_max_age=%dd, top_k=%s, min_score=%.2f)",
        incremental,
        inc_hours,
        max_age_days,
        k if k is not None else "UNLIMITED",
        threshold,
    )

    # 1. Always purge closed, expired, applied, and >60-day-old jobs first
    await _prune_inactive_recommendations(db, job_max_age_cutoff=job_max_age_cutoff)

    candidate_ids = await _fetch_active_candidate_ids(db, cutoff_date)
    total_candidates = len(candidate_ids)
    if not candidate_ids:
        await db.commit()
        return {
            "status": "completed",
            "candidates_scanned": 0,
            "recommendations_upserted": 0,
            "duration_seconds": round(time.perf_counter() - start_time, 2),
        }

    total_upserted = 0
    if not incremental:
        full_job_vectors = await _load_active_job_vectors(db, job_max_age_cutoff=job_max_age_cutoff)
        if full_job_vectors:
            for i in range(0, total_candidates, chunk_size):
                chunk = candidate_ids[i : i + chunk_size]
                total_upserted += await _process_candidate_chunk(
                    db,
                    candidate_ids=chunk,
                    job_vectors=full_job_vectors,
                    top_k=k,
                    min_score=threshold,
                    now=now,
                    batch_date=batch_date,
                    replace_stale=True,
                )
                await db.commit()
    else:
        # Split active candidates:
        # - backfill_cids: new candidates / recently updated profiles -> scan 60-day job pool
        # - incremental_cids: existing candidates -> scan ONLY jobs created/updated in last ~26h
        backfill_cids, incremental_cids = await _split_candidates_for_incremental(
            db, candidate_ids=candidate_ids, since=incremental_since
        )

        if backfill_cids:
            full_job_vectors = await _load_active_job_vectors(db, job_max_age_cutoff=job_max_age_cutoff)
            if full_job_vectors:
                for i in range(0, len(backfill_cids), chunk_size):
                    chunk = backfill_cids[i : i + chunk_size]
                    total_upserted += await _process_candidate_chunk(
                        db,
                        candidate_ids=chunk,
                        job_vectors=full_job_vectors,
                        top_k=k,
                        min_score=threshold,
                        now=now,
                        batch_date=batch_date,
                        replace_stale=True,
                    )
                    await db.commit()

        if incremental_cids:
            recent_job_vectors = await _load_active_job_vectors(
                db,
                job_max_age_cutoff=job_max_age_cutoff,
                updated_since=incremental_since,
            )
            if recent_job_vectors:
                for i in range(0, len(incremental_cids), chunk_size):
                    chunk = incremental_cids[i : i + chunk_size]
                    total_upserted += await _process_candidate_chunk(
                        db,
                        candidate_ids=chunk,
                        job_vectors=recent_job_vectors,
                        top_k=k,
                        min_score=threshold,
                        now=now,
                        batch_date=batch_date,
                        replace_stale=False,
                    )
                    await db.commit()
            else:
                await db.commit()

    elapsed = round(time.perf_counter() - start_time, 2)
    logger.info(
        "[BatchReco] Finished: candidates=%d, upserted=%d, incremental=%s, duration=%.2fs",
        total_candidates,
        total_upserted,
        incremental,
        elapsed,
    )
    return {
        "status": "completed",
        "candidates_scanned": total_candidates,
        "recommendations_upserted": total_upserted,
        "duration_seconds": elapsed,
    }


async def refresh_candidate_recommendations(
    db: AsyncSession,
    candidate_id: UUID,
    *,
    top_k: int | None = None,
    min_score: float | None = None,
    job_max_age_days: int | None = None,
) -> int:
    """Compute and store Top-K FastMatch recommendations immediately for a single candidate."""
    k = top_k if (top_k is not None and top_k > 0) else settings.batch_reco_top_k
    threshold = (
        min_score
        if (min_score is not None and min_score >= 0.0)
        else settings.batch_reco_min_score
    )
    max_age_days = (
        job_max_age_days
        if (job_max_age_days is not None and job_max_age_days > 0)
        else settings.batch_reco_job_max_age_days
    )
    now = datetime.now(timezone.utc)
    job_vectors = await _load_active_job_vectors(
        db, job_max_age_cutoff=now - timedelta(days=max_age_days)
    )
    if not job_vectors:
        return 0
    upserted = await _process_candidate_chunk(
        db,
        candidate_ids=[candidate_id],
        job_vectors=job_vectors,
        top_k=k,
        min_score=threshold,
        now=now,
        batch_date=now.date(),
        replace_stale=True,
    )
    await db.commit()
    return upserted


async def _fetch_active_candidate_ids(db: AsyncSession, cutoff_date: datetime) -> list[UUID]:
    """Retrieve active candidates who have profile embeddings."""
    sql_with_activity = text(
        """
        SELECT DISTINCT cpe.candidate_id
        FROM candidate_profile_embeddings cpe
        JOIN candidate_profiles cp ON cpe.candidate_id = cp.id
        JOIN users u ON cp.user_id = u.id
        WHERE cpe.section = 'full'
          AND u.is_active = true
          AND (cp.updated_at >= :cutoff OR u.updated_at >= :cutoff)
        """
    )
    try:
        res = await db.execute(sql_with_activity, {"cutoff": cutoff_date})
        return [row[0] for row in res.fetchall()]
    except Exception as exc:
        logger.debug("[BatchReco] Activity query fallback (%s)", exc)
        await db.rollback()
        res = await db.execute(
            text("SELECT DISTINCT candidate_id FROM candidate_profile_embeddings WHERE section = 'full'")
        )
        return [row[0] for row in res.fetchall()]


async def _split_candidates_for_incremental(
    db: AsyncSession,
    *,
    candidate_ids: list[UUID],
    since: datetime,
) -> tuple[list[UUID], list[UUID]]:
    """Split candidates into backfill (new or recently edited profile) vs incremental (26h jobs only)."""
    sql = text(
        """
        SELECT cp.id
        FROM candidate_profiles cp
        WHERE cp.id = ANY(:cids)
          AND (
              cp.updated_at >= :since
              OR NOT EXISTS (
                  SELECT 1 FROM recommendation_results rr WHERE rr.candidate_id = cp.id
              )
          )
        """
    )
    try:
        res = await db.execute(sql, {"cids": candidate_ids, "since": since})
        raw = res.fetchall() if hasattr(res, "fetchall") else []
        backfill_set = {row[0] for row in raw} if isinstance(raw, list) else set()
        backfill = [c for c in candidate_ids if c in backfill_set]
        incremental = [c for c in candidate_ids if c not in backfill_set]
        return backfill, incremental
    except Exception:
        await db.rollback()
        return candidate_ids, []


async def _load_active_job_vectors(
    db: AsyncSession,
    *,
    job_max_age_cutoff: datetime,
    updated_since: datetime | None = None,
) -> dict[UUID, dict[str, tuple[float, ...]]]:
    """Load pre-normalized embeddings for active, published, non-expired jobs within max age."""
    params: dict[str, Any] = {
        "sections": list(_JOB_TARGET_SECTIONS),
        "job_cutoff": job_max_age_cutoff,
    }
    incremental_clause = ""
    if updated_since is not None:
        incremental_clause = "AND (j.created_at >= :updated_since OR j.updated_at >= :updated_since)"
        params["updated_since"] = updated_since

    sql = text(
        f"""
        SELECT je.job_id, je.section, CAST(je.embedding AS TEXT) AS emb_text
        FROM job_embeddings je
        JOIN jobs j ON je.job_id = j.id
        WHERE j.is_active = true
          AND j.job_status = 'PUBLISHED'
          AND (j.ai_processing_status = 'COMPLETED' OR j.ai_processing_status IS NULL)
          AND (j.closes_on IS NULL OR j.closes_on >= CURRENT_DATE)
          AND j.created_at >= :job_cutoff
          {incremental_clause}
          AND je.section = ANY(:sections)
        """
    )
    res = await db.execute(sql, params)
    raw_rows = res.fetchall() if hasattr(res, "fetchall") else []
    if not isinstance(raw_rows, list):
        return {}
    job_vectors: dict[UUID, dict[str, tuple[float, ...]]] = defaultdict(dict)
    for row in raw_rows:
        job_id, section, emb_raw = row[0], row[1], row[2]
        vec = _parse_vector(emb_raw)
        if vec is not None:
            job_vectors[job_id][str(section)] = vec
    return dict(job_vectors)


async def _prune_inactive_recommendations(
    db: AsyncSession,
    *,
    job_max_age_cutoff: datetime,
) -> None:
    """Remove recommendations for inactive, closed, expired, >60-day-old, or applied jobs."""
    await db.execute(
        text(
            """
            DELETE FROM recommendation_results r
            USING jobs j
            WHERE r.job_id = j.id
              AND (
                  j.is_active = false
                  OR j.job_status != 'PUBLISHED'
                  OR (j.closes_on IS NOT NULL AND j.closes_on < CURRENT_DATE)
                  OR j.created_at < :job_cutoff
              )
            """
        ),
        {"job_cutoff": job_max_age_cutoff},
    )
    await db.execute(
        text(
            """
            DELETE FROM recommendation_results r
            USING applications a
            WHERE r.candidate_id = a.candidate_id
              AND r.job_id = a.job_id
            """
        )
    )


async def _process_candidate_chunk(
    db: AsyncSession,
    *,
    candidate_ids: list[UUID],
    job_vectors: dict[UUID, dict[str, tuple[float, ...]]],
    top_k: int | None,
    min_score: float,
    now: datetime,
    batch_date: date,
    replace_stale: bool = False,
) -> int:
    """Load chunk embeddings + applications, compute multi-section FastMatch, and bulk upsert."""
    if not candidate_ids or not job_vectors:
        return 0

    cand_res = await db.execute(
        text(
            """
            SELECT candidate_id, section, CAST(embedding AS TEXT) AS emb_text
            FROM candidate_profile_embeddings
            WHERE candidate_id = ANY(:cids)
              AND section = ANY(:sections)
            """
        ),
        {"cids": candidate_ids, "sections": list(_CAND_TARGET_SECTIONS)},
    )
    cand_vectors: dict[UUID, dict[str, tuple[float, ...]]] = defaultdict(dict)
    for row in cand_res.fetchall():
        cid, sec, emb_raw = row[0], row[1], row[2]
        vec = _parse_vector(emb_raw)
        if vec is not None:
            cand_vectors[cid][str(sec)] = vec

    applied_res = await db.execute(
        text(
            """
            SELECT candidate_id, job_id
            FROM applications
            WHERE candidate_id = ANY(:cids)
            """
        ),
        {"cids": candidate_ids},
    )
    applied_map: dict[UUID, set[UUID]] = defaultdict(set)
    for row in applied_res.fetchall():
        applied_map[row[0]].add(row[1])

    upsert_rows: list[dict[str, Any]] = []
    evaluated_cids: list[UUID] = []
    for cid in candidate_ids:
        c_vecs = cand_vectors.get(cid)
        if not c_vecs:
            continue
        evaluated_cids.append(cid)
        applied_jobs = applied_map.get(cid, set())

        scored: list[tuple[UUID, float]] = []
        for jid, j_vecs in job_vectors.items():
            if jid in applied_jobs:
                continue
            score = compute_fast_match_score_from_vectors(c_vecs, j_vecs)
            if score >= min_score:
                scored.append((jid, score))

        if not scored:
            continue

        scored.sort(key=lambda item: item[1], reverse=True)
        selected = scored[:top_k] if (top_k is not None and top_k > 0) else scored
        for jid, score in selected:
            upsert_rows.append(
                {
                    "cid": cid,
                    "jid": jid,
                    "score": score,
                    "now": now,
                    "batch_date": batch_date,
                    "skills_json": json.dumps([]),
                }
            )

    if upsert_rows:
        upsert_sql = text(
            """
            INSERT INTO recommendation_results
                (candidate_id, job_id, score, match_type, created_at, updated_at, batch_date, matched_skills_preview)
            VALUES
                (:cid, :jid, :score, 'FAST_MATCH_BATCH', :now, :now, :batch_date, CAST(:skills_json AS jsonb))
            ON CONFLICT (candidate_id, job_id) DO UPDATE SET
                score = EXCLUDED.score,
                match_type = EXCLUDED.match_type,
                updated_at = EXCLUDED.updated_at,
                batch_date = EXCLUDED.batch_date
            """
        )
        await db.execute(upsert_sql, upsert_rows)

    if evaluated_cids and replace_stale:
        # Full / single-candidate rebuild evaluated all active <60d jobs: purge older unmatched rows
        await db.execute(
            text(
                """
                DELETE FROM recommendation_results
                WHERE candidate_id = ANY(:cids)
                  AND updated_at < :now
                """
            ),
            {"cids": evaluated_cids, "now": now},
        )

    return len(upsert_rows)
