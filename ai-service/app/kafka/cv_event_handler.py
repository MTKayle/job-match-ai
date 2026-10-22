"""CV-event handler — business logic invoked by the Kafka cv-events consumer.

Responsibilities
----------------
1. **CV_UPLOADED event**:
   - Resolves and reads the uploaded PDF from storage.
   - Parses the CV using ``CVExtractor`` (pypdf + Gemini structured output -> ``CVExtractedData``).
   - Generates and stores per-section vector embeddings via ``EmbeddingService.embed_candidate()``.
   - Updates the ``cvs`` record: sets ``ai_processing_status = 'COMPLETED'`` and saves metadata.
   - Auto-fills the candidate's profile (headline, summary) if currently blank.
   - In line with our 3-tier hybrid architecture: skips real-time fan-out writes to
     ``recommendation_results`` (candidates receive instant fresh matches on-demand
     via HNSW queries, and batch cron computes digests nightly).

2. **CANDIDATE_PROFILE_UPDATED event**:
   - Triggered when candidate edits skills, headline, summary, or work history in the UI.
   - Directly constructs ``CandidateSections`` from payload text (NO expensive LLM call!).
   - Re-embeds sections into ``candidate_embeddings`` in ~100-200ms.
   - Keeps vector embeddings 100% synchronized with profile mutations.
"""

from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.cv_extractor import CVExtractor
from app.ai.embedding_service import CandidateSections, EmbeddingService
from app.core.config import settings
from app.db.session import SessionLocal
from app.integrations.gemini import GeminiAIProvider

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Public entry-points (invoked by the Kafka consumer loop)
# ---------------------------------------------------------------------------


async def handle_cv_uploaded(payload: dict) -> None:  # type: ignore[type-arg]
    """Handle ``CV_UPLOADED``: extract text -> Gemini parse -> embed sections -> update status.

    Args:
        payload: Deserialized Kafka message value.
                 Expected fields: ``cv_id``, ``candidate_id``, ``object_key``,
                 ``original_filename``.
    """
    candidate_id_raw = payload.get("candidate_id") or payload.get("candidateId")
    cv_id_raw = payload.get("cv_id") or payload.get("cvId")
    object_key = payload.get("object_key") or payload.get("objectKey") or ""

    if not candidate_id_raw or not cv_id_raw:
        logger.error(
            "[CV_UPLOADED] Missing candidate_id or cv_id in payload - skipping. payload=%s",
            payload,
        )
        return

    candidate_id = UUID(str(candidate_id_raw))
    cv_id = UUID(str(cv_id_raw))
    logger.info("[CV_UPLOADED] Processing cv_id=%s, candidate_id=%s, object_key=%s", cv_id, candidate_id, object_key)

    # 1. Resolve file bytes from local or shared storage
    file_bytes = resolve_file_bytes(object_key)
    if not file_bytes:
        logger.error(
            "[CV_UPLOADED] File not found or empty for object_key=%s. Marking CV as FAILED.",
            object_key,
        )
        await _mark_cv_status(cv_id=cv_id, status="FAILED", error="File not found or empty")
        return

    # 2. Extract structured data & sections using CVExtractor
    async with SessionLocal() as db:
        provider = GeminiAIProvider()
        extractor = CVExtractor(provider=provider)
        embedding_svc = EmbeddingService(provider=provider, db=db)

        try:
            cv_data, sections = await extractor.extract_and_build_sections(file_bytes)
            logger.info(
                "[CV_UPLOADED] Extracted CV for '%s' (%s): %d skills, %d experiences, %d educations",
                cv_data.full_name or "<unknown>",
                candidate_id,
                len(cv_data.skills),
                len(cv_data.experiences),
                len(cv_data.educations),
            )
        except Exception as exc:
            logger.error("[CV_UPLOADED] CV extraction failed for cv_id=%s: %s", cv_id, exc)
            await _mark_cv_status(cv_id=cv_id, status="FAILED", error=str(exc))
            return

        # 3. Generate & store section vector embeddings
        try:
            embed_res = await embedding_svc.embed_candidate(candidate_id, sections, replace=True)
            logger.info(
                "[CV_UPLOADED] Stored %d section embeddings for candidate_id=%s: %s",
                len(embed_res.sections_processed),
                candidate_id,
                embed_res.sections_processed,
            )
        except Exception as exc:
            await db.rollback()
            logger.error("[CV_UPLOADED] Embedding candidate failed for cv_id=%s: %s", cv_id, exc)
            await _mark_cv_status(cv_id=cv_id, status="FAILED", error=f"Embedding error: {exc}")
            return

        # 4. Update CV record to COMPLETED and save metadata
        now = datetime.now(timezone.utc)
        meta_dict = {
            "full_name": cv_data.full_name,
            "skills": cv_data.skills,
            "summary": cv_data.professional_summary,
            "processed_at": now.isoformat(),
        }

        try:
            await db.execute(
                text(
                    """
                    UPDATE cvs
                    SET ai_processing_status = 'COMPLETED',
                        metadata = :metadata,
                        updated_at = :now
                    WHERE id = :cv_id
                    """
                ),
                {
                    "cv_id": cv_id,
                    "metadata": json.dumps(meta_dict),
                    "now": now,
                },
            )

            # 5. Auto-fill CandidateProfile headline/summary if currently empty
            await _auto_fill_profile_if_empty(
                db=db,
                candidate_id=candidate_id,
                summary=cv_data.professional_summary,
                now=now,
            )

            await db.commit()
            logger.info(
                "[CV_UPLOADED] Successfully completed AI processing for cv_id=%s, candidate_id=%s",
                cv_id,
                candidate_id,
            )
        except Exception as exc:
            await db.rollback()
            logger.error(
                "[CV_UPLOADED] Failed to update CV record or profile for cv_id=%s: %s",
                cv_id,
                exc,
            )


async def handle_candidate_profile_updated(payload: dict) -> None:  # type: ignore[type-arg]
    """Handle ``CANDIDATE_PROFILE_UPDATED``: rebuild sections and re-embed.

    Executes purely via text concatenation and embedding model (<200ms)
    without invoking Gemini LLM parsing.

    Args:
        payload: Expected fields: ``candidate_id``, ``headline``, ``summary``,
                 ``skills`` (list[str]), ``total_experience_months``.
    """
    candidate_id_raw = payload.get("candidate_id") or payload.get("candidateId")
    if not candidate_id_raw:
        logger.error(
            "[CANDIDATE_PROFILE_UPDATED] Missing candidate_id in payload - skipping. payload=%s",
            payload,
        )
        return

    candidate_id = UUID(str(candidate_id_raw))
    logger.info("[CANDIDATE_PROFILE_UPDATED] Refreshing embeddings for candidate_id=%s", candidate_id)

    sections = _build_sections_from_profile_payload(payload)

    async with SessionLocal() as db:
        provider = GeminiAIProvider()
        embedding_svc = EmbeddingService(provider=provider, db=db)

        try:
            embed_res = await embedding_svc.embed_candidate(candidate_id, sections, replace=True)
            await db.commit()
            logger.info(
                "[CANDIDATE_PROFILE_UPDATED] Successfully updated %d section embeddings for candidate_id=%s: %s",
                len(embed_res.sections_processed),
                candidate_id,
                embed_res.sections_processed,
            )
        except Exception as exc:
            await db.rollback()
            logger.error(
                "[CANDIDATE_PROFILE_UPDATED] Embedding failed for candidate_id=%s: %s",
                candidate_id,
                exc,
            )


# ---------------------------------------------------------------------------
# Storage & Utility Helpers
# ---------------------------------------------------------------------------


def resolve_file_bytes(object_key: str) -> bytes | None:
    """Locate and read the CV PDF file bytes from local or shared volumes.

    Checks configured storage directory and common fallback paths.
    """
    if not object_key:
        return None

    clean_key = object_key.replace("\\", "/").lstrip("/")

    # Search candidates
    candidate_paths = [
        Path(settings.storage_local_dir) / clean_key,
        Path("../backend/uploads") / clean_key,
        Path("./backend/uploads") / clean_key,
        Path("../uploads") / clean_key,
        Path("./uploads") / clean_key,
    ]

    for p in candidate_paths:
        try:
            if p.is_file():
                return p.read_bytes()
        except OSError:
            continue

    return None


async def _mark_cv_status(cv_id: UUID, status: str, error: str = "") -> None:
    """Update ai_processing_status on the cvs table."""
    now = datetime.now(timezone.utc)
    meta = json.dumps({"error": error, "failed_at": now.isoformat()}) if error else "{}"

    async with SessionLocal() as db:
        try:
            await db.execute(
                text(
                    """
                    UPDATE cvs
                    SET ai_processing_status = :status,
                        metadata = :metadata,
                        updated_at = :now
                    WHERE id = :cv_id
                    """
                ),
                {"status": status, "metadata": meta, "now": now, "cv_id": cv_id},
            )
            await db.commit()
        except Exception as exc:
            await db.rollback()
            logger.warning("_mark_cv_status failed for cv_id=%s: %s", cv_id, exc)


async def _auto_fill_profile_if_empty(
    db: AsyncSession, candidate_id: UUID, summary: str, now: datetime
) -> None:
    """Fill candidate_profiles summary if it is currently blank."""
    if not summary.strip():
        return

    try:
        # Check if profile summary is currently empty
        res = await db.execute(
            text("SELECT summary FROM candidate_profiles WHERE id = :cid LIMIT 1"),
            {"cid": candidate_id},
        )
        row = res.fetchone()
        if row and not row[0]:
            await db.execute(
                text(
                    """
                    UPDATE candidate_profiles
                    SET summary = :summary,
                        updated_at = :now
                    WHERE id = :cid
                    """
                ),
                {"summary": summary, "now": now, "cid": candidate_id},
            )
            logger.info("Auto-filled candidate_profiles summary for candidate_id=%s", candidate_id)
    except Exception as exc:
        logger.debug("Auto-fill profile check skipped or failed: %s", exc)


def _build_sections_from_profile_payload(payload: dict) -> CandidateSections:  # type: ignore[type-arg]
    """Assemble CandidateSections directly from CANDIDATE_PROFILE_UPDATED payload fields."""
    headline = str(payload.get("headline") or "").strip()
    summary = str(payload.get("summary") or "").strip()

    skills_raw = payload.get("skills") or []
    if isinstance(skills_raw, list):
        skills_text = ", ".join(str(s).strip() for s in skills_raw if str(s).strip())
    else:
        skills_text = str(skills_raw).strip()

    exp_months = payload.get("total_experience_months") or payload.get("totalExperienceMonths")
    exp_text = f"Total experience: {exp_months} months." if exp_months else ""

    summary_text = f"{headline}\n{summary}".strip() if headline else summary

    full_parts = [p for p in [summary_text, f"Skills: {skills_text}" if skills_text else "", exp_text] if p]
    full_text = "\n\n".join(full_parts)

    return CandidateSections(
        summary=summary_text,
        skills=skills_text,
        experience=exp_text,
        full=full_text,
    )
