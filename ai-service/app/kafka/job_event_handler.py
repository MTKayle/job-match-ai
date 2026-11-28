"""Job-event handler — core business logic invoked by the Kafka consumer.

Responsibilities
----------------
1. **JD extraction**: Parse the raw JD text from the event payload using
   ``JDExtractor`` (Gemini structured output → ``JDExtractedData``).

2. **Job embedding**: Convert parsed sections to pgvector embeddings via
   ``EmbeddingService.embed_job()``.  Uses ``replace=True`` so re-publishing
   or updating a job is fully idempotent.

3. **2-way recommendation refresh**: For each active candidate that already
   has a ``full`` embedding, compute a fast cosine similarity score against the
   new/updated job and upsert a row in ``recommendation_results``.  This keeps
   the recommendation table "warm" so candidate-facing queries are instant.

   Batch size is governed by ``settings.kafka_reco_refresh_limit`` (default 100)
   to bound the per-event latency.  A production deployment would fan this out
   to a separate background task queue (e.g. Celery / Arq) for very large
   candidate pools.

Error handling
--------------
Every stage is wrapped so a failure in one step (e.g. the LLM call) does not
prevent the others.  The consumer commits the Kafka offset only after the
handler returns successfully; on transient errors the consumer will retry via
its normal ``auto_offset_reset`` strategy.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.embedding_service import EmbeddingService
from app.ai.jd_extractor import JDExtractor, JDExtractedData
from app.core.config import settings
from app.db.session import SessionLocal
from app.integrations.gemini import GeminiAIProvider

logger = logging.getLogger(__name__)


async def _sync_job_requirements_if_empty(
    db: AsyncSession, job_id: UUID, jd_data: JDExtractedData, event_type: str = "JOB"
) -> None:
    """Populate job_requirements table from AI extracted data if no requirements exist."""
    try:
        res = await db.execute(
            text("SELECT count(*) FROM job_requirements WHERE job_id = :job_id"),
            {"job_id": job_id},
        )
        if (res.scalar() or 0) > 0:
            return

        now = datetime.now(timezone.utc)
        to_insert = []
        for s in getattr(jd_data, "required_skills", []):
            name = getattr(s, "skill_name", "") or getattr(s, "name", "")
            if name and name.strip():
                to_insert.append({
                    "job_id": job_id,
                    "category": "SKILL",
                    "name": name.strip(),
                    "minimum_years": int(s.minimum_years) if getattr(s, "minimum_years", 0) else None,
                    "minimum_proficiency": getattr(s, "proficiency_level", None) or None,
                    "is_required": True,
                    "now": now,
                })
        for s in getattr(jd_data, "preferred_skills", []):
            name = getattr(s, "skill_name", "") or getattr(s, "name", "")
            if name and name.strip():
                to_insert.append({
                    "job_id": job_id,
                    "category": "SKILL",
                    "name": name.strip(),
                    "minimum_years": int(s.minimum_years) if getattr(s, "minimum_years", 0) else None,
                    "minimum_proficiency": getattr(s, "proficiency_level", None) or None,
                    "is_required": False,
                    "now": now,
                })
        min_exp = getattr(jd_data, "min_experience_years", 0.0)
        if min_exp and min_exp > 0:
            to_insert.append({
                "job_id": job_id,
                "category": "EXPERIENCE",
                "name": f"{min_exp} years experience",
                "minimum_years": int(min_exp),
                "minimum_proficiency": None,
                "is_required": True,
                "now": now,
            })
        edu = getattr(jd_data, "education_level", "")
        if edu and edu.strip():
            to_insert.append({
                "job_id": job_id,
                "category": "EDUCATION",
                "name": edu.strip(),
                "minimum_years": None,
                "minimum_proficiency": None,
                "is_required": True,
                "now": now,
            })

        for row in to_insert:
            await db.execute(
                text(
                    """
                    INSERT INTO job_requirements (id, job_id, category, name, minimum_years, minimum_proficiency, is_required, created_at, updated_at)
                    VALUES (gen_random_uuid(), :job_id, :category, :name, :minimum_years, :minimum_proficiency, :is_required, :now, :now)
                    ON CONFLICT (job_id, category, name) DO NOTHING
                    """
                ),
                row,
            )
        await db.commit()
        if to_insert:
            logger.info("[%s] Synced %d requirements into job_requirements for job_id=%s", event_type, len(to_insert), job_id)
    except Exception as exc:
        logger.debug("Failed to sync AI requirements into job_requirements: %s", exc)


# ---------------------------------------------------------------------------
# Public entry-points (called from the Kafka consumer loop)
# ---------------------------------------------------------------------------


async def handle_job_published(payload: dict) -> None:  # type: ignore[type-arg]
    """Handle ``JOB_PUBLISHED`` event: extract JD -> embed -> refresh recommendations.

    Args:
        payload: Deserialised Kafka message value (dict from JSON).
                 Expected fields: ``job_id``, ``title``, ``description``,
                 ``required_skills`` (list[str]), ``min_experience_years``,
                 ``location``, ``company_id``.
    """
    job_id_raw = payload.get("job_id") or payload.get("jobId")
    if not job_id_raw:
        logger.error("[JOB_PUBLISHED] Missing job_id in payload - skipping. payload=%s", payload)
        return

    job_id = UUID(str(job_id_raw))
    logger.info("[JOB_PUBLISHED] Processing job_id=%s", job_id)

    raw_jd_text = _build_raw_jd_text(payload)
    await _process_job_event(job_id=job_id, raw_jd_text=raw_jd_text, event_type="JOB_PUBLISHED")


async def handle_job_updated(payload: dict) -> None:  # type: ignore[type-arg]
    """Handle ``JOB_UPDATED`` event: re-extract JD -> re-embed -> refresh recommendations.

    Args:
        payload: Same structure as ``JOB_PUBLISHED`` (fields that changed).
    """
    job_id_raw = payload.get("job_id") or payload.get("jobId")
    if not job_id_raw:
        logger.error("[JOB_UPDATED] Missing job_id in payload - skipping. payload=%s", payload)
        return

    job_id = UUID(str(job_id_raw))
    logger.info("[JOB_UPDATED] Re-processing job_id=%s", job_id)

    raw_jd_text = _build_raw_jd_text(payload)
    await _process_job_event(job_id=job_id, raw_jd_text=raw_jd_text, event_type="JOB_UPDATED")


# ---------------------------------------------------------------------------
# Internal orchestration
# ---------------------------------------------------------------------------


async def _process_job_event(job_id: UUID, raw_jd_text: str, event_type: str) -> None:
    """Shared pipeline: JD extract -> embed -> recommendation refresh."""
    async with SessionLocal() as db:
        from app.services.usage_tracker import usage_scope

        provider = GeminiAIProvider()
        extractor = JDExtractor(provider=provider)
        embedding_svc = EmbeddingService(provider=provider, db=db)

        # Stage 1: JD Extraction
        try:
            async with usage_scope("JD_EXTRACTION", job_id=job_id, session_ref=f"job:{job_id}"):
                _jd_data, job_sections = await extractor.extract_and_build_sections(raw_jd_text)
            logger.info(
                "[%s] JD extracted for job_id=%s - title=%r",
                event_type,
                job_id,
                _jd_data.job_title,
            )
            await _sync_job_requirements_if_empty(db, job_id, _jd_data, event_type)
        except Exception as exc:
            logger.error(
                "[%s] JD extraction failed for job_id=%s: %s. Aborting pipeline.",
                event_type,
                job_id,
                exc,
            )
            try:
                await db.execute(
                    text("UPDATE jobs SET ai_processing_status = 'FAILED', updated_at = :now WHERE id = :job_id"),
                    {"job_id": job_id, "now": datetime.now(timezone.utc)},
                )
                await db.commit()
            except Exception:
                await db.rollback()
            return

        # Stage 2: Embedding
        try:
            async with usage_scope("JD_EMBEDDING", job_id=job_id, session_ref=f"job:{job_id}"):
                embed_result = await embedding_svc.embed_job(job_id, job_sections, replace=True)
            now = datetime.now(timezone.utc)
            await db.execute(
                text(
                    """
                    UPDATE jobs
                    SET ai_processing_status = 'COMPLETED',
                        updated_at = :now
                    WHERE id = :job_id
                    """
                ),
                {"job_id": job_id, "now": now},
            )
            await db.commit()
            logger.info(
                "[%s] Embedded %d sections for job_id=%s and marked COMPLETED: %s",
                event_type,
                len(embed_result.sections_processed),
                job_id,
                embed_result.sections_processed,
            )
        except Exception as exc:
            await db.rollback()
            logger.error(
                "[%s] Embedding failed for job_id=%s: %s. Aborting pipeline.",
                event_type,
                job_id,
                exc,
            )
            try:
                await db.execute(
                    text("UPDATE jobs SET ai_processing_status = 'FAILED', updated_at = :now WHERE id = :job_id"),
                    {"job_id": job_id, "now": datetime.now(timezone.utc)},
                )
                await db.commit()
            except Exception:
                await db.rollback()
            return

        # Stage 3: 2-way Recommendation Refresh (Optional / Configurable)
        if not settings.enable_realtime_reco_refresh:
            logger.info(
                "[%s] Real-time recommendation fanout is disabled (hybrid mode: on-demand HNSW + batch cron). "
                "Skipping write fanout for job_id=%s.",
                event_type,
                job_id,
            )
            return

        try:
            refreshed = await _refresh_recommendations_for_job(db, job_id)
            await db.commit()
            logger.info(
                "[%s] Refreshed %d candidate recommendation scores for job_id=%s",
                event_type,
                refreshed,
                job_id,
            )
        except Exception as exc:
            await db.rollback()
            logger.warning(
                "[%s] Recommendation refresh failed for job_id=%s: %s. "
                "Embeddings already committed - continuing.",
                event_type,
                job_id,
                exc,
            )


async def _refresh_recommendations_for_job(db: AsyncSession, job_id: UUID) -> int:
    """Compute and upsert fast-match scores for all active candidates vs. this job.

    Fetches the job's ``full`` section embedding once, then does a batched
    cosine distance scan against all candidate ``full`` embeddings.

    Returns:
        Number of candidate recommendation rows upserted.
    """
    # Fetch the job's full-section embedding vector (verify it exists)
    job_vec_result = await db.execute(
        text(
            "SELECT id FROM job_embeddings WHERE job_id = :job_id AND section = 'full' LIMIT 1"
        ),
        {"job_id": job_id},
    )
    if job_vec_result.fetchone() is None:
        logger.warning(
            "_refresh_recommendations_for_job: no 'full' embedding found for job_id=%s", job_id
        )
        return 0

    # Compute cosine similarity for all active candidate full-section embeddings.
    # (1 - cosine_distance) -> similarity score in [0, 1].
    # LIMIT bounds per-event latency; production would use a work queue for scale.
    scan_sql = text(
        """
        SELECT ce.candidate_id,
               (1 - (ce.embedding <=> je.embedding)) AS score
        FROM candidate_profile_embeddings ce
        CROSS JOIN job_embeddings je
        WHERE je.job_id = :job_id
          AND je.section = 'full'
          AND ce.section  = 'full'
        ORDER BY score DESC
        LIMIT :limit
        """
    )
    scan_result = await db.execute(
        scan_sql,
        {"job_id": job_id, "limit": settings.kafka_reco_refresh_limit},
    )
    candidates = scan_result.fetchall()

    if not candidates:
        return 0

    now = datetime.now(timezone.utc)
    upserted = 0

    for row in candidates:
        candidate_id: UUID = row[0]
        score: float = float(row[1])

        # DELETE + INSERT (idempotent upsert without requiring ON CONFLICT)
        await db.execute(
            text(
                "DELETE FROM recommendation_results "
                "WHERE candidate_id = :cid AND job_id = :jid"
            ),
            {"cid": candidate_id, "jid": job_id},
        )
        await db.execute(
            text(
                """
                INSERT INTO recommendation_results
                    (candidate_id, job_id, score, match_type, created_at)
                VALUES
                    (:cid, :jid, :score, 'FAST_MATCH', :now)
                """
            ),
            {
                "cid": candidate_id,
                "jid": job_id,
                "score": score,
                "now": now,
            },
        )
        upserted += 1

    return upserted


# ---------------------------------------------------------------------------
# Utility: Build raw JD text from the Kafka event payload fields
# ---------------------------------------------------------------------------


def _build_raw_jd_text(payload: dict) -> str:  # type: ignore[type-arg]
    """Assemble a readable JD text block from Kafka event payload fields.

    The Java backend publishes individual structured fields (title, description,
    required_skills, etc.).  We concatenate them into a single document that
    JDExtractor expects so that all section embeddings are as rich as possible.
    """
    parts: list[str] = []

    title = payload.get("title", "")
    if title:
        parts.append(f"Job Title: {title}")

    location = payload.get("location", "")
    if location:
        parts.append(f"Location: {location}")

    min_exp = payload.get("min_experience_years") or payload.get("minExperienceYears")
    if min_exp is not None:
        parts.append(f"Minimum Experience: {min_exp} year(s)")

    description = payload.get("description", "")
    if description:
        parts.append(f"\nJob Description:\n{description}")

    required_skills = payload.get("required_skills") or payload.get("requiredSkills") or []
    if required_skills:
        skills_text = ", ".join(str(s) for s in required_skills)
        parts.append(f"\nRequired Skills: {skills_text}")

    return "\n".join(parts)
