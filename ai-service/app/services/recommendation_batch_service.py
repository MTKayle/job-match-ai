"""Offline Batch Recommendation Service (Cron / Scheduled Worker).

Architecture & Purpose
----------------------
In a hybrid recommendation architecture:
1. **Real-time Event**: When a job or CV is published, it is embedded into pgvector.
   Real-time fan-out writes are SKIPPED to prevent database CPU spikes.
2. **On-Demand**: When a candidate opens their dashboard, an instant HNSW vector
   search is performed (<50ms) to return the freshest jobs.
3. **Batch Cron (This Service)**: Runs periodically (e.g., nightly at 2:00 AM or
   every 4-6 hours) to pre-compute and store top-K job recommendations in
   ``recommendation_results`` for all *recently active* candidates.

This table serves:
- **Daily Job Alert emails** (sent at 8:00 AM).
- **Mobile Push notifications**.
- **Cold-start instant dashboard loads** without hitting pgvector indexes.

Active Filtering Optimization
-----------------------------
To avoid wasting compute on abandoned accounts, only candidates whose profile
or user record was active within ``days_active`` (default 30 days) are processed.
"""

from __future__ import annotations

import logging
import time
from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings

logger = logging.getLogger(__name__)


async def run_batch_recommendation_refresh(
    db: AsyncSession,
    *,
    days_active: int | None = None,
    top_k: int | None = None,
    batch_size: int | None = None,
) -> dict[str, Any]:
    """Execute offline batch recommendation refresh for active candidates.

    Args:
        db: SQLAlchemy async session.
        days_active: Only process candidates active within this many days.
                     If <= 0 or None, defaults to ``settings.batch_reco_days_active``.
        top_k: Number of top recommended jobs to save per candidate.
        batch_size: Candidate chunk size per transaction commit.

    Returns:
        Summary dictionary with execution metrics:
        ``{"status": "completed", "candidates_scanned": N, "recommendations_upserted": M, "duration_seconds": X}``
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

    cutoff_date = datetime.now(timezone.utc) - timedelta(days=target_days)
    logger.info(
        "[BatchReco] Starting batch recommendation refresh: days_active=%d (since %s), top_k=%d, batch_size=%d",
        target_days,
        cutoff_date.isoformat(),
        k,
        chunk_size,
    )

    # 1. Fetch eligible active candidates who have a 'full' embedding
    # We attempt joining users / candidate_profiles to filter by activity.
    # If the database does not have users/candidate_profiles tables (e.g. in minimal test DB),
    # fallback to all candidates in candidate_profile_embeddings.
    candidate_ids = await _fetch_active_candidate_ids(db, cutoff_date)
    total_candidates = len(candidate_ids)
    logger.info("[BatchReco] Found %d active candidates with full embeddings.", total_candidates)

    if not candidate_ids:
        return {
            "status": "completed",
            "candidates_scanned": 0,
            "recommendations_upserted": 0,
            "duration_seconds": round(time.perf_counter() - start_time, 2),
        }

    # 2. Iterate through candidate chunks and compute recommendations
    total_upserted = 0
    now = datetime.now(timezone.utc)

    for i in range(0, total_candidates, chunk_size):
        chunk = candidate_ids[i : i + chunk_size]
        chunk_upserted = 0

        for candidate_id in chunk:
            upserted = await _compute_and_store_top_jobs_for_candidate(
                db, candidate_id=candidate_id, top_k=k, now=now
            )
            chunk_upserted += upserted

        # Commit per chunk to avoid giant long-running transactions
        await db.commit()
        total_upserted += chunk_upserted
        logger.info(
            "[BatchReco] Processed chunk %d/%d candidates, upserted %d recommendations.",
            min(i + chunk_size, total_candidates),
            total_candidates,
            chunk_upserted,
        )

    elapsed = round(time.perf_counter() - start_time, 2)
    logger.info(
        "[BatchReco] Batch recommendation finished: %d candidates, %d recommendations in %.2fs",
        total_candidates,
        total_upserted,
        elapsed,
    )

    return {
        "status": "completed",
        "candidates_scanned": total_candidates,
        "recommendations_upserted": total_upserted,
        "duration_seconds": elapsed,
    }


async def _fetch_active_candidate_ids(db: AsyncSession, cutoff_date: datetime) -> list[UUID]:
    """Retrieve candidate IDs who have a 'full' embedding in candidate_profile_embeddings and were recently active."""
    # Preferred query: Join with users / candidate_profiles for active timestamp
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
        logger.debug(
            "[BatchReco] Activity-filtered query skipped (%s), falling back to all candidate profile embeddings.",
            exc,
        )
        await db.rollback()
        # Fallback: All candidates who have a 'full' section embedding in candidate_profile_embeddings
        fallback_sql = text(
            "SELECT DISTINCT candidate_id FROM candidate_profile_embeddings WHERE section = 'full'"
        )
        res = await db.execute(fallback_sql)
        return [row[0] for row in res.fetchall()]


async def _compute_and_store_top_jobs_for_candidate(
    db: AsyncSession, candidate_id: UUID, top_k: int, now: datetime
) -> int:
    """Compute top-k cosine similarity jobs for a single candidate and upsert."""
    # Find top-k jobs using pgvector HNSW index on candidate_profile_embeddings (Profile vector, section = 'full')
    vector_search_sql = text(
        """
        SELECT je.job_id,
               (1 - (je.embedding <=> cpe.embedding)) AS score
        FROM candidate_profile_embeddings cpe
        CROSS JOIN job_embeddings je
        JOIN jobs j ON je.job_id = j.id
        WHERE cpe.candidate_id = :candidate_id
          AND cpe.section = 'full'
          AND je.section = 'full'
          AND j.is_active = true
          AND j.job_status = 'PUBLISHED'
        ORDER BY cpe.embedding <=> je.embedding ASC
        LIMIT :limit
        """
    )

    try:
        search_res = await db.execute(vector_search_sql, {"candidate_id": candidate_id, "limit": top_k})
        top_jobs = search_res.fetchall()
    except Exception as exc:
        logger.warning(
            "[BatchReco] Vector similarity search failed for candidate_id=%s: %s",
            candidate_id,
            exc,
        )
        return 0

    if not top_jobs:
        return 0

    # Prune closed or inactive jobs from existing recommendations (avoids wiping active recommendations)
    await db.execute(
        text(
            """
            DELETE FROM recommendation_results
            WHERE candidate_id = :cid
              AND job_id IN (
                  SELECT id FROM jobs WHERE is_active = false OR job_status != 'PUBLISHED'
              )
            """
        ),
        {"cid": candidate_id},
    )

    count = 0
    for row in top_jobs:
        job_id: UUID = row[0]
        score: float = float(row[1])

        # Idempotent upsert: if job already recommended, updates score without deleting or duplicating
        await db.execute(
            text(
                """
                INSERT INTO recommendation_results
                    (candidate_id, job_id, score, match_type, created_at)
                VALUES
                    (:cid, :jid, :score, 'BATCH_CRON', :now)
                ON CONFLICT (candidate_id, job_id) DO UPDATE SET
                    score = EXCLUDED.score,
                    match_type = EXCLUDED.match_type
                """
            ),
            {
                "cid": candidate_id,
                "jid": job_id,
                "score": score,
                "now": now,
            },
        )
        count += 1

    return count
