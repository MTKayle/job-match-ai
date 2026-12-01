"""Application-event handler — background AI processing for application events.

Responsibilities
----------------
1. **APPLICATION_CREATED event**:
   - Computes deterministic Fast Match baseline (< 10ms) from the specific submitted
     CV's vector embeddings (cv_embeddings) against the job's vector embeddings (job_embeddings).
   - Writes the baseline score snapshot into the ``application_matches`` table.
   - Also updates ``match_results`` for backwards compatibility.

2. **APPLICATION_CV_UPDATED event**:
   - Triggered when a candidate updates their submitted CV while status is APPLIED.
   - Recomputes Fast Match for the new CV vector snapshot against the job description.
   - Updates the score snapshot in ``application_matches``.
   - Invalidates stale Deep Match recruiter screenings in ``recruiter_application_screenings``.

3. **APPLICATION_STATUS_CHANGED event**:
   - Status transitions (APPLIED -> SCREENING -> SHORTLISTED -> INTERVIEW -> ACCEPTED / REJECTED).
   - When transitioning into SCREENING or beyond, automatically sets ``is_locked = TRUE``
     on the ``applications`` record to prevent subsequent CV modifications.
"""

from __future__ import annotations

import json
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

_LOCKED_STATUSES = {"SCREENING", "REVIEWING", "SHORTLISTED", "INTERVIEW", "ACCEPTED", "REJECTED"}


# ---------------------------------------------------------------------------
# Public entry-points (invoked by Kafka consumer)
# ---------------------------------------------------------------------------


async def handle_application_created(payload: dict) -> None:  # type: ignore[type-arg]
    """Handle ``APPLICATION_CREATED``: compute CV Fast Match baseline & save to application_matches.

    Args:
        payload: Expected fields: ``application_id``, ``candidate_id``,
                 ``job_id``, ``cv_id``, ``status``.
    """
    candidate_id_raw = payload.get("candidate_id") or payload.get("candidateId")
    job_id_raw = payload.get("job_id") or payload.get("jobId")
    app_id_raw = payload.get("application_id") or payload.get("applicationId")
    cv_id_raw = payload.get("cv_id") or payload.get("cvId")

    if not candidate_id_raw or not job_id_raw:
        logger.error(
            "[APPLICATION_CREATED] Missing candidate_id or job_id in payload - skipping. payload=%s",
            payload,
        )
        return

    candidate_id = UUID(str(candidate_id_raw))
    job_id = UUID(str(job_id_raw))
    app_id = UUID(str(app_id_raw)) if app_id_raw else None
    cv_id = UUID(str(cv_id_raw)) if cv_id_raw else None

    logger.info(
        "[APPLICATION_CREATED] Processing application_id=%s, candidate_id=%s, job_id=%s, cv_id=%s",
        app_id,
        candidate_id,
        job_id,
        cv_id,
    )

    async with SessionLocal() as db:
        now = datetime.now(timezone.utc)

        # Resolve cv_id from DB if not passed in event payload
        if cv_id is None and app_id is not None:
            cv_id = await _resolve_cv_id_from_application(db, app_id)

        try:
            provider = GeminiAIProvider()
            embedding_svc = make_embedding_service(provider=provider, db=db)
            calculator = make_match_calculator(provider=provider, embedding_svc=embedding_svc)

            # Compute Fast Match using CV embeddings snapshot (fallback to candidate if cv_id missing)
            if cv_id is not None and hasattr(calculator, "fast_match_cv"):
                fast_result = await calculator.fast_match_cv(
                    cv_id=cv_id, job_id=job_id, candidate_id=candidate_id
                )
            else:
                fast_result = await calculator.fast_match(candidate_id=candidate_id, job_id=job_id)

            skill_scores = [
                s.score for s in fast_result.section_scores if s.candidate_section == "skills"
            ]
            exp_scores = [
                s.score for s in fast_result.section_scores if s.candidate_section == "experience"
            ]
            skill_score = (
                round(sum(skill_scores) / len(skill_scores), 4)
                if skill_scores
                else 0.0
            )
            exp_score = (
                round(sum(exp_scores) / len(exp_scores), 4)
                if exp_scores
                else 0.0
            )
            edu_score = fast_result.education_score
            overall_score = round(fast_result.overall_score, 4)

            # Step 1: Compute skills breakdown and insert snapshot baseline into application_matches
            matched_skills: list[str] = []
            missing_skills: list[str] = []
            explanation: str = ""
            try:
                from app.api.internal.matching_router import _compute_fast_match_breakdown
                from app.ai.match_calculator import calibrate_skill_compliance
                matched_skills, missing_skills, explanation, skill_compliance_score = await _compute_fast_match_breakdown(
                    db=db,
                    candidate_id=candidate_id or cv_id,
                    job_id=job_id,
                    cv_id=cv_id,
                    overall_score=fast_result.overall_score,
                    education_status=fast_result.education_status,
                    experience_status=fast_result.experience_status,
                    candidate_years=fast_result.candidate_experience_years,
                    candidate_rel_years=fast_result.candidate_relevant_years,
                    required_years=fast_result.required_experience_years,
                )
                total_req = len(matched_skills) + len(missing_skills)
                overall_score, skill_score = calibrate_skill_compliance(
                    raw_overall=overall_score,
                    raw_skill=skill_score,
                    skill_compliance_score=skill_compliance_score,
                    total_req=total_req,
                )
            except Exception as b_exc:
                logger.warning("[APPLICATION_CREATED] Could not compute breakdown: %s", b_exc)

            if app_id is not None and cv_id is not None:
                insert_app_match_sql = text(
                    """
                    INSERT INTO application_matches (
                        id, application_id, cv_id, overall_score, skill_score,
                        experience_score, education_score, matched_skills, missing_skills, explanation, created_at, updated_at
                    ) VALUES (
                        gen_random_uuid(), :app_id, :cv_id, :overall, :skill,
                        :exp, :edu, :matched::jsonb, :missing::jsonb, :explanation, :now, :now
                    )
                    ON CONFLICT (application_id) DO UPDATE SET
                        cv_id = EXCLUDED.cv_id,
                        overall_score = EXCLUDED.overall_score,
                        skill_score = EXCLUDED.skill_score,
                        experience_score = EXCLUDED.experience_score,
                        education_score = EXCLUDED.education_score,
                        matched_skills = EXCLUDED.matched_skills,
                        missing_skills = EXCLUDED.missing_skills,
                        explanation = EXCLUDED.explanation,
                        updated_at = EXCLUDED.updated_at
                    """
                )
                await db.execute(
                    insert_app_match_sql,
                    {
                        "app_id": app_id,
                        "cv_id": cv_id,
                        "overall": overall_score,
                        "skill": skill_score,
                        "exp": exp_score,
                        "edu": edu_score,
                        "matched": json.dumps(matched_skills),
                        "missing": json.dumps(missing_skills),
                        "explanation": explanation,
                        "now": now,
                    },
                )

            await db.commit()

            logger.info(
                "[APPLICATION_CREATED] Successfully computed & saved Fast Match baseline "
                "(overall=%.4f, skill=%.4f, exp=%.4f, edu=%s) into application_matches for application=%s, cv=%s, job=%s",
                overall_score,
                skill_score,
                exp_score,
                f"{edu_score:.4f}" if edu_score is not None else "N/A",
                app_id,
                cv_id,
                job_id,
            )

        except Exception as exc:
            await db.rollback()
            logger.warning(
                "[APPLICATION_CREATED] Fast Match calculation failed for app=%s, candidate=%s, job=%s: %s",
                app_id,
                candidate_id,
                job_id,
                exc,
            )


async def handle_application_cv_updated(payload: dict) -> None:  # type: ignore[type-arg]
    """Handle ``APPLICATION_CV_UPDATED``: recompute Fast Match for new CV and invalidate stale cache.

    Args:
        payload: Expected fields: ``application_id``, ``candidate_id``,
                 ``job_id``, ``cv_id``, ``old_cv_id``.
    """
    app_id_raw = payload.get("application_id") or payload.get("applicationId")
    candidate_id_raw = payload.get("candidate_id") or payload.get("candidateId")
    job_id_raw = payload.get("job_id") or payload.get("jobId")
    cv_id_raw = payload.get("cv_id") or payload.get("cvId")

    if not app_id_raw or not cv_id_raw or not job_id_raw:
        logger.error(
            "[APPLICATION_CV_UPDATED] Missing application_id, cv_id, or job_id in payload: %s",
            payload,
        )
        return

    app_id = UUID(str(app_id_raw))
    cv_id = UUID(str(cv_id_raw))
    job_id = UUID(str(job_id_raw))
    candidate_id = UUID(str(candidate_id_raw)) if candidate_id_raw else None

    logger.info(
        "[APPLICATION_CV_UPDATED] Recomputing Fast Match for application_id=%s with new cv_id=%s, job_id=%s",
        app_id,
        cv_id,
        job_id,
    )

    async with SessionLocal() as db:
        now = datetime.now(timezone.utc)

        try:
            provider = GeminiAIProvider()
            embedding_svc = make_embedding_service(provider=provider, db=db)
            calculator = make_match_calculator(provider=provider, embedding_svc=embedding_svc)

            if hasattr(calculator, "fast_match_cv"):
                fast_result = await calculator.fast_match_cv(
                    cv_id=cv_id, job_id=job_id, candidate_id=candidate_id
                )
            else:
                fast_result = await calculator.fast_match(
                    candidate_id=candidate_id or cv_id, job_id=job_id
                )

            skill_scores = [
                s.score for s in fast_result.section_scores if s.candidate_section == "skills"
            ]
            exp_scores = [
                s.score for s in fast_result.section_scores if s.candidate_section == "experience"
            ]
            skill_score = (
                round(sum(skill_scores) / len(skill_scores), 4)
                if skill_scores
                else 0.0
            )
            exp_score = (
                round(sum(exp_scores) / len(exp_scores), 4)
                if exp_scores
                else 0.0
            )
            edu_score = fast_result.education_score
            overall_score = round(fast_result.overall_score, 4)

            # Step 1: Compute skills breakdown and update or insert application_matches
            matched_skills: list[str] = []
            missing_skills: list[str] = []
            explanation: str = ""
            try:
                from app.api.internal.matching_router import _compute_fast_match_breakdown
                from app.ai.match_calculator import calibrate_skill_compliance
                matched_skills, missing_skills, explanation, skill_compliance_score = await _compute_fast_match_breakdown(
                    db=db,
                    candidate_id=candidate_id or cv_id,
                    job_id=job_id,
                    cv_id=cv_id,
                    overall_score=fast_result.overall_score,
                    education_status=fast_result.education_status,
                    experience_status=fast_result.experience_status,
                    candidate_years=fast_result.candidate_experience_years,
                    candidate_rel_years=fast_result.candidate_relevant_years,
                    required_years=fast_result.required_experience_years,
                )
                total_req = len(matched_skills) + len(missing_skills)
                overall_score, skill_score = calibrate_skill_compliance(
                    raw_overall=overall_score,
                    raw_skill=skill_score,
                    skill_compliance_score=skill_compliance_score,
                    total_req=total_req,
                )
            except Exception as b_exc:
                logger.warning("[APPLICATION_CV_UPDATED] Could not compute breakdown: %s", b_exc)

            update_app_match_sql = text(
                """
                INSERT INTO application_matches (
                    id, application_id, cv_id, overall_score, skill_score,
                    experience_score, education_score, matched_skills, missing_skills, explanation, created_at, updated_at
                ) VALUES (
                    gen_random_uuid(), :app_id, :cv_id, :overall, :skill,
                    :exp, :edu, :matched::jsonb, :missing::jsonb, :explanation, :now, :now
                )
                ON CONFLICT (application_id) DO UPDATE SET
                    cv_id = EXCLUDED.cv_id,
                    overall_score = EXCLUDED.overall_score,
                    skill_score = EXCLUDED.skill_score,
                    experience_score = EXCLUDED.experience_score,
                    education_score = EXCLUDED.education_score,
                    matched_skills = EXCLUDED.matched_skills,
                    missing_skills = EXCLUDED.missing_skills,
                    explanation = EXCLUDED.explanation,
                    updated_at = EXCLUDED.updated_at
                """
            )
            await db.execute(
                update_app_match_sql,
                {
                    "app_id": app_id,
                    "cv_id": cv_id,
                    "overall": overall_score,
                    "skill": skill_score,
                    "exp": exp_score,
                    "edu": edu_score,
                    "matched": json.dumps(matched_skills),
                    "missing": json.dumps(missing_skills),
                    "explanation": explanation,
                    "now": now,
                },
            )

            # Step 2: Soft invalidate Deep Match recruiter screening (preserve previous screening and mark is_stale = true)
            soft_invalidate_screening_sql = text(
                """
                UPDATE recruiter_application_screenings
                SET is_stale = TRUE,
                    updated_at = :now
                WHERE application_id = :app_id
                """
            )
            await db.execute(soft_invalidate_screening_sql, {"app_id": app_id, "now": now})

            await db.commit()
            logger.info(
                "[APPLICATION_CV_UPDATED] Successfully updated Fast Match (overall=%.4f) & marked existing screening as stale for application=%s",
                overall_score,
                app_id,
            )

        except Exception as exc:
            await db.rollback()
            logger.error(
                "[APPLICATION_CV_UPDATED] Failed to update Fast Match for application_id=%s: %s",
                app_id,
                exc,
            )


async def handle_application_status_changed(payload: dict) -> None:  # type: ignore[type-arg]
    """Handle ``APPLICATION_STATUS_CHANGED``: lock application when entering review/selection stages."""
    app_id_raw = payload.get("application_id") or payload.get("applicationId")
    new_status = str(payload.get("new_status") or payload.get("newStatus") or "").upper()
    old_status = str(payload.get("old_status") or payload.get("oldStatus") or "UNKNOWN")

    logger.info(
        "[APPLICATION_STATUS_CHANGED] application_id=%s changed status: %s -> %s",
        app_id_raw,
        old_status,
        new_status,
    )

    if not app_id_raw:
        return

    app_id = UUID(str(app_id_raw))

    # If application enters SCREENING, SHORTLISTED, INTERVIEW, ACCEPTED, or REJECTED, lock it in database
    if new_status in _LOCKED_STATUSES:
        async with SessionLocal() as db:
            now = datetime.now(timezone.utc)
            try:
                lock_sql = text(
                    """
                    UPDATE applications
                    SET is_locked = TRUE,
                        updated_at = :now
                    WHERE id = :app_id
                    """
                )
                await db.execute(lock_sql, {"app_id": app_id, "now": now})
                await db.commit()
                logger.info(
                    "[APPLICATION_STATUS_CHANGED] Locked application_id=%s (status=%s)",
                    app_id,
                    new_status,
                )
            except Exception as exc:
                await db.rollback()
                logger.warning(
                    "[APPLICATION_STATUS_CHANGED] Failed to lock application_id=%s: %s",
                    app_id,
                    exc,
                )


# ---------------------------------------------------------------------------
# Internal Helpers
# ---------------------------------------------------------------------------


async def _resolve_cv_id_from_application(db: AsyncSession, app_id: UUID) -> UUID | None:
    """Fetch cv_id from the applications table if omitted from the event payload."""
    query = text("SELECT cv_id FROM applications WHERE id = :app_id LIMIT 1")
    try:
        res = await db.execute(query, {"app_id": app_id})
        if hasattr(res, "fetchone"):
            row = res.fetchone()
            if row and (isinstance(row, (tuple, list)) or hasattr(row, "_mapping")):
                val = row[0]
                if isinstance(val, (UUID, str)) and val:
                    return UUID(str(val))
        return None
    except Exception as exc:
        logger.debug("_resolve_cv_id_from_application failed: %s", exc)
        return None
