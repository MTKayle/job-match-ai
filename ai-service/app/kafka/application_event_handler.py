"""Application-event handler — background AI processing for application events.

Responsibilities
----------------
1. **APPLICATION_CREATED event**:
   - When a candidate submits a job application, checks if a match score already exists
     in ``match_results`` for the ``(candidate_id, job_id)`` pair.
   - If a score is already present (e.g. from prior browsing or deep matching):
     SKIPS re-computation to preserve data integrity and eliminate redundant compute.
   - If NO score exists (e.g. direct apply, referral, search link):
     Computes a deterministic **Fast Match baseline (< 10ms)** using pgvector section
     cosine similarities, then inserts the baseline score into ``match_results``.
   - **Targeted single-pair compute**: Computes ONLY for this 1 applicant and 1 job.
     Never scans or re-ranks the rest of the database!

2. **APPLICATION_STATUS_CHANGED event**:
   - Status transitions (APPLIED -> SHORTLISTED -> INTERVIEW -> ACCEPTED/REJECTED)
     belong to the Recruiter workflow and Notification service.
   - Handled here as an informational event without AI re-computation.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.embedding_service import make_embedding_service
from app.ai.match_calculator import make_match_calculator
from app.db.session import SessionLocal
from app.integrations.gemini import GeminiAIProvider

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Public entry-points (invoked by Kafka consumer)
# ---------------------------------------------------------------------------


async def handle_application_created(payload: dict) -> None:  # type: ignore[type-arg]
    """Handle ``APPLICATION_CREATED``: compute baseline Fast Match if not present.

    Args:
        payload: Expected fields: ``application_id``, ``candidate_id``,
                 ``job_id``, ``cv_id``, ``status``.
    """
    candidate_id_raw = payload.get("candidate_id") or payload.get("candidateId")
    job_id_raw = payload.get("job_id") or payload.get("jobId")
    app_id_raw = payload.get("application_id") or payload.get("applicationId")

    if not candidate_id_raw or not job_id_raw:
        logger.error(
            "[APPLICATION_CREATED] Missing candidate_id or job_id in payload - skipping. payload=%s",
            payload,
        )
        return

    candidate_id = UUID(str(candidate_id_raw))
    job_id = UUID(str(job_id_raw))
    app_id = str(app_id_raw or "<none>")

    logger.info(
        "[APPLICATION_CREATED] Processing application_id=%s, candidate_id=%s, job_id=%s",
        app_id,
        candidate_id,
        job_id,
    )

    async with SessionLocal() as db:
        # Step 1: Check if match_results already has a score for this pair
        existing = await _get_existing_match_result(db, candidate_id=candidate_id, job_id=job_id)
        if existing is not None:
            logger.info(
                "[APPLICATION_CREATED] Match result already exists for candidate=%s, job=%s (score=%.4f). "
                "Skipping recomputation.",
                candidate_id,
                job_id,
                float(existing["overall_score"]),
            )
            return

        # Step 2: Compute deterministic Fast Match baseline (<10ms)
        try:
            provider = GeminiAIProvider()
            embedding_svc = make_embedding_service(provider=provider, db=db)
            calculator = make_match_calculator(provider=provider, embedding_svc=embedding_svc)

            fast_result = await calculator.fast_match(candidate_id, job_id)

            skill_scores = [
                s.score for s in fast_result.section_scores if s.candidate_section == "skills"
            ]
            exp_scores = [
                s.score for s in fast_result.section_scores if s.candidate_section == "experience"
            ]
            edu_scores = [
                s.score for s in fast_result.section_scores if s.candidate_section == "education"
            ]

            skill_score = (
                round(sum(skill_scores) / len(skill_scores), 4)
                if skill_scores
                else round(fast_result.overall_score, 4)
            )
            exp_score = (
                round(sum(exp_scores) / len(exp_scores), 4)
                if exp_scores
                else round(fast_result.overall_score, 4)
            )
            edu_score = (
                round(sum(edu_scores) / len(edu_scores), 4)
                if edu_scores
                else round(fast_result.overall_score, 4)
            )
            overall_score = round(fast_result.overall_score, 4)

            # Step 3: Insert baseline score into match_results
            now = datetime.now(timezone.utc)
            explanation = "Fast Match baseline computed automatically on application submission."

            insert_sql = text(
                """
                INSERT INTO match_results (
                    candidate_id, job_id, overall_score, skill_score,
                    experience_score, education_score, explanation,
                    created_at, updated_at
                ) VALUES (
                    :cid, :jid, :overall, :skill, :exp, :edu, :explanation, :now, :now
                )
                ON CONFLICT (candidate_id, job_id) DO UPDATE SET
                    overall_score = EXCLUDED.overall_score,
                    skill_score = EXCLUDED.skill_score,
                    experience_score = EXCLUDED.experience_score,
                    education_score = EXCLUDED.education_score,
                    updated_at = EXCLUDED.updated_at
                """
            )

            await db.execute(
                insert_sql,
                {
                    "cid": candidate_id,
                    "jid": job_id,
                    "overall": overall_score,
                    "skill": skill_score,
                    "exp": exp_score,
                    "edu": edu_score,
                    "explanation": explanation,
                    "now": now,
                },
            )
            await db.commit()

            logger.info(
                "[APPLICATION_CREATED] Successfully computed & saved Fast Match baseline "
                "(overall=%.4f, skill=%.4f, exp=%.4f, edu=%.4f) for candidate=%s, job=%s",
                overall_score,
                skill_score,
                exp_score,
                edu_score,
                candidate_id,
                job_id,
            )

        except Exception as exc:
            await db.rollback()
            logger.warning(
                "[APPLICATION_CREATED] Fast Match calculation failed for candidate=%s, job=%s: %s. "
                "Application will proceed without baseline score.",
                candidate_id,
                job_id,
                exc,
            )


async def handle_application_status_changed(payload: dict) -> None:  # type: ignore[type-arg]
    """Handle ``APPLICATION_STATUS_CHANGED``: log status transitions."""
    app_id = payload.get("application_id") or payload.get("applicationId") or "?"
    candidate_id = payload.get("candidate_id") or payload.get("candidateId") or "?"
    job_id = payload.get("job_id") or payload.get("jobId") or "?"
    old_status = payload.get("old_status") or payload.get("oldStatus") or "UNKNOWN"
    new_status = payload.get("new_status") or payload.get("newStatus") or "UNKNOWN"

    logger.info(
        "[APPLICATION_STATUS_CHANGED] application_id=%s changed status: %s -> %s (candidate=%s, job=%s)",
        app_id,
        old_status,
        new_status,
        candidate_id,
        job_id,
    )


# ---------------------------------------------------------------------------
# Internal Helpers
# ---------------------------------------------------------------------------


async def _get_existing_match_result(
    db: AsyncSession, candidate_id: UUID, job_id: UUID
) -> dict[str, object] | None:
    """Check if match_results already has an entry for (candidate_id, job_id)."""
    check_sql = text(
        """
        SELECT id, overall_score
        FROM match_results
        WHERE candidate_id = :cid AND job_id = :jid
        LIMIT 1
        """
    )
    try:
        res = await db.execute(check_sql, {"cid": candidate_id, "jid": job_id})
        row = res.fetchone()
        if row:
            return {"id": row[0], "overall_score": row[1]}
        return None
    except Exception as exc:
        logger.debug("_get_existing_match_result query skipped or failed: %s", exc)
        return None
