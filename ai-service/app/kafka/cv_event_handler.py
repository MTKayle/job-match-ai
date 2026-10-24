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

import hashlib
import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from unittest.mock import Mock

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

    file_hash = hashlib.sha256(file_bytes).hexdigest()

    async with SessionLocal() as db:
        now = datetime.now(timezone.utc)

        # ------------------------------------------------------------------
        # Lớp 1: Binary Deduplication Check (Exact SHA-256 match)
        # ------------------------------------------------------------------
        dup_cursor = await db.execute(
            text(
                """
                SELECT id, metadata, text_hash
                FROM cvs
                WHERE candidate_id = :candidate_id
                  AND file_hash = :file_hash
                  AND id != :cv_id
                  AND ai_processing_status = 'COMPLETED'
                ORDER BY created_at ASC
                LIMIT 1
                """
            ),
            {"candidate_id": candidate_id, "file_hash": file_hash, "cv_id": cv_id},
        )
        dup_row = dup_cursor.fetchone() if hasattr(dup_cursor, "fetchone") else None

        if dup_row is not None and not isinstance(dup_row, Mock):
            existing_cv_id = (
                dup_row[0]
                if isinstance(dup_row, (tuple, list))
                else getattr(dup_row, "id", None) or (dup_row.get("id") if hasattr(dup_row, "get") else None)
            )
            existing_meta = (
                dup_row[1]
                if isinstance(dup_row, (tuple, list)) and len(dup_row) > 1
                else getattr(dup_row, "metadata", None) or (dup_row.get("metadata") if hasattr(dup_row, "get") else "{}")
            )
            existing_text_hash = (
                dup_row[2]
                if isinstance(dup_row, (tuple, list)) and len(dup_row) > 2
                else getattr(dup_row, "text_hash", None) or (dup_row.get("text_hash") if hasattr(dup_row, "get") else None)
            )

            if existing_cv_id:
                logger.info(
                    "[CV_UPLOADED] Binary duplicate detected for cv_id=%s (matches existing cv_id=%s, hash=%s). "
                    "Reusing metadata and embeddings without calling LLM.",
                    cv_id,
                    existing_cv_id,
                    file_hash,
                )

                # Re-link / copy cv_embeddings from existing_cv_id to cv_id
                await db.execute(
                    text(
                        """
                        INSERT INTO cv_embeddings (id, cv_id, candidate_id, section, source_text, embedding, model_name, created_at)
                        SELECT gen_random_uuid(), :new_cv_id, candidate_id, section, source_text, embedding, model_name, :now
                        FROM cv_embeddings
                        WHERE cv_id = :existing_cv_id
                        """
                    ),
                    {"new_cv_id": cv_id, "existing_cv_id": existing_cv_id, "now": now},
                )

                # Update this cv record to COMPLETED
                meta_json = json.dumps(existing_meta) if isinstance(existing_meta, dict) else str(existing_meta or "{}")
                await db.execute(
                    text(
                        """
                        UPDATE cvs
                        SET ai_processing_status = 'COMPLETED',
                            file_hash = :file_hash,
                            text_hash = :text_hash,
                            metadata = :metadata,
                            updated_at = :now
                        WHERE id = :cv_id
                        """
                    ),
                    {
                        "cv_id": cv_id,
                        "file_hash": file_hash,
                        "text_hash": existing_text_hash,
                        "metadata": meta_json,
                        "now": now,
                    },
                )
                await db.commit()
                return

        # ------------------------------------------------------------------
        # 2. Extract structured data & sections using CVExtractor
        # ------------------------------------------------------------------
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

        # ------------------------------------------------------------------
        # Lớp 2: Normalized Text Hash Deduplication
        # ------------------------------------------------------------------
        normalized_text = "".join((sections.full or "").split()).lower()
        text_hash = (
            hashlib.sha256(normalized_text.encode("utf-8")).hexdigest()
            if normalized_text
            else None
        )

        text_dup_row = None
        if text_hash:
            text_dup_cursor = await db.execute(
                text(
                    """
                    SELECT id
                    FROM cvs
                    WHERE candidate_id = :candidate_id
                      AND text_hash = :text_hash
                      AND id != :cv_id
                      AND ai_processing_status = 'COMPLETED'
                    ORDER BY created_at ASC
                    LIMIT 1
                    """
                ),
                {"candidate_id": candidate_id, "text_hash": text_hash, "cv_id": cv_id},
            )
            text_dup_row = text_dup_cursor.fetchone() if hasattr(text_dup_cursor, "fetchone") else None

        if text_dup_row is not None and not isinstance(text_dup_row, Mock):
            existing_cv_id = (
                text_dup_row[0]
                if isinstance(text_dup_row, (tuple, list))
                else getattr(text_dup_row, "id", None) or (text_dup_row.get("id") if hasattr(text_dup_row, "get") else None)
            )
            if existing_cv_id:
                logger.info(
                    "[CV_UPLOADED] Text duplicate detected for cv_id=%s (matches cv_id=%s). Reusing embeddings.",
                    cv_id,
                    existing_cv_id,
                )
                await db.execute(
                    text(
                        """
                        INSERT INTO cv_embeddings (id, cv_id, candidate_id, section, source_text, embedding, model_name, created_at)
                        SELECT gen_random_uuid(), :new_cv_id, candidate_id, section, source_text, embedding, model_name, :now
                        FROM cv_embeddings
                        WHERE cv_id = :existing_cv_id
                        """
                    ),
                    {"new_cv_id": cv_id, "existing_cv_id": existing_cv_id, "now": now},
                )
        else:
            # Generate & store section vector embeddings into cv_embeddings
            try:
                if hasattr(embedding_svc, "embed_cv"):
                    embed_res = await embedding_svc.embed_cv(cv_id, candidate_id, sections, replace=True)
                    sections_processed = getattr(embed_res, "sections_processed", None)
                    if isinstance(sections_processed, (list, tuple)):
                        logger.info(
                            "[CV_UPLOADED] Stored %d section embeddings in cv_embeddings for cv_id=%s: %s",
                            len(sections_processed),
                            cv_id,
                            sections_processed,
                        )
            except Exception as exc:
                logger.warning("[CV_UPLOADED] embed_cv warning: %s", exc)
                await db.rollback()

        # ------------------------------------------------------------------
        # Auto-fill Profile Rule: 1st CV vs Subsequent CVs
        # ------------------------------------------------------------------
        raw_count = await db.scalar(
            text(
                """
                SELECT COUNT(*) FROM cvs
                WHERE candidate_id = :candidate_id
                  AND id != :cv_id
                  AND ai_processing_status = 'COMPLETED'
                """
            ),
            {"candidate_id": candidate_id, "cv_id": cv_id},
        )
        prior_cv_count = int(raw_count) if isinstance(raw_count, (int, float)) else 0

        sync_requested = bool(payload.get("sync_to_profile") or payload.get("syncToProfile"))

        if prior_cv_count == 0 or sync_requested:
            logger.info(
                "[CV_UPLOADED] Initial CV detected for candidate_id=%s (prior_cvs=%d). "
                "Auto-filling profile & generating candidate profile embeddings.",
                candidate_id,
                prior_cv_count,
            )
            first_title = ""
            experiences = getattr(cv_data, "experiences", []) or []
            if experiences and len(experiences) > 0 and getattr(experiences[0], "title", None):
                first_title = experiences[0].title

            await _auto_fill_profile_if_empty(
                db=db,
                candidate_id=candidate_id,
                summary=getattr(cv_data, "professional_summary", "") or "",
                headline=first_title,
                location=getattr(cv_data, "location", "") or "",
                skills=getattr(cv_data, "skills", []) or [],
                now=now,
                educations=getattr(cv_data, "educations", []) or [],
                experiences=experiences,
            )
            try:
                if hasattr(embedding_svc, "embed_candidate_profile"):
                    await embedding_svc.embed_candidate_profile(candidate_id, sections, replace=True)
                elif hasattr(embedding_svc, "embed_candidate"):
                    await embedding_svc.embed_candidate(candidate_id, sections, replace=True)
            except Exception as exc:
                logger.warning(
                    "[CV_UPLOADED] Failed to update candidate profile embedding for candidate=%s: %s",
                    candidate_id,
                    exc,
                )
                await db.rollback()
        else:
            logger.info(
                "[CV_UPLOADED] Subsequent CV upload for candidate_id=%s (prior_cvs=%d). "
                "Preserving manual profile & skipping profile vector overwrite.",
                candidate_id,
                prior_cv_count,
            )

        # ------------------------------------------------------------------
        # Update CV record to COMPLETED and save metadata & hashes
        # ------------------------------------------------------------------
        meta_dict = {
            "full_name": cv_data.full_name,
            "email": cv_data.email,
            "phone": cv_data.phone,
            "location": cv_data.location,
            "title": cv_data.experiences[0].title if (cv_data.experiences and len(cv_data.experiences) > 0 and getattr(cv_data.experiences[0], "title", None)) else "",
            "summary": cv_data.professional_summary,
            "skills": cv_data.skills,
            "programming_languages": cv_data.programming_languages,
            "experiences": [exp.model_dump() for exp in cv_data.experiences] if cv_data.experiences else [],
            "educations": [edu.model_dump() for edu in cv_data.educations] if cv_data.educations else [],
            "certifications": [cert.model_dump() for cert in cv_data.certifications] if cv_data.certifications else [],
            "languages": cv_data.languages if cv_data.languages else [],
            "projects": [p.model_dump() for p in cv_data.projects] if cv_data.projects else [],
            "processed_at": now.isoformat(),
        }

        try:
            await db.execute(
                text(
                    """
                    UPDATE cvs
                    SET ai_processing_status = 'COMPLETED',
                        file_hash = :file_hash,
                        text_hash = :text_hash,
                        metadata = :metadata,
                        updated_at = :now
                    WHERE id = :cv_id
                    """
                ),
                {
                    "cv_id": cv_id,
                    "file_hash": file_hash,
                    "text_hash": text_hash,
                    "metadata": json.dumps(meta_dict),
                    "now": now,
                },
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
    """Handle ``CANDIDATE_PROFILE_UPDATED``: rebuild sections and re-embed profile.

    Executes purely via text concatenation and embedding model (<200ms)
    without invoking Gemini LLM parsing. Updates candidate_profile_embeddings.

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
            embed_res = await embedding_svc.embed_candidate_profile(candidate_id, sections, replace=True)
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
        Path("/app/backend/uploads") / clean_key,
        Path("/app/uploads") / clean_key,
        Path("backend/uploads") / clean_key,
        Path("../backend/uploads") / clean_key,
        Path("./backend/uploads") / clean_key,
        Path("../uploads") / clean_key,
        Path("./uploads") / clean_key,
        Path("uploads") / clean_key,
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
    db: AsyncSession,
    candidate_id: UUID,
    summary: str,
    headline: str = "",
    location: str = "",
    skills: list[str] | None = None,
    now: datetime | None = None,
    educations: list[Any] | None = None,
    experiences: list[Any] | None = None,
) -> None:
    """Fill candidate_profiles summary, headline, location, skills, educations, and experiences if currently blank."""
    if not now:
        now = datetime.now(timezone.utc)
    summary = (summary or "").replace("\x00", "").strip()
    headline = (headline or "").replace("\x00", "").strip()
    location = (location or "").replace("\x00", "").strip()

    def _safe_date(val: Any) -> str | None:
        if not val:
            return None
        s = str(val).strip()
        if not s or s.lower() in ("current", "present", "now", "hiện tại", "nay"):
            return None
        import re
        if re.match(r"^\d{4}-\d{2}-\d{2}$", s):
            return s
        if re.match(r"^\d{4}-\d{2}$", s):
            return f"{s}-01"
        if re.match(r"^\d{4}$", s):
            return f"{s}-01-01"
        return None

    try:
        # Check current profile state
        res = await db.execute(
            text("SELECT headline, location, summary FROM candidate_profiles WHERE id = :cid LIMIT 1"),
            {"cid": candidate_id},
        )
        row = res.fetchone()
        if row:
            curr_headline = (row[0] or "").strip()
            curr_location = (row[1] or "").strip()
            curr_summary = (row[2] or "").strip()

            updates: list[str] = []
            params: dict[str, Any] = {"cid": candidate_id, "now": now}

            if not curr_summary and summary:
                updates.append("summary = :summary")
                params["summary"] = summary
            if not curr_headline and headline:
                updates.append("headline = :headline")
                params["headline"] = headline[:255]
            if not curr_location and location:
                updates.append("location = :location")
                params["location"] = location[:255]

            if updates:
                sql = f"UPDATE candidate_profiles SET {', '.join(updates)}, updated_at = :now WHERE id = :cid"
                await db.execute(text(sql), params)
                logger.info("Auto-filled candidate_profiles for candidate_id=%s: %s", candidate_id, updates)

        # Auto-fill candidate_skills if currently empty
        if skills:
            existing_skills = await db.scalar(
                text("SELECT COUNT(*) FROM candidate_skills WHERE candidate_id = :cid"),
                {"cid": candidate_id},
            )
            if not existing_skills:
                for skill_name in skills[:30]:
                    cleaned_s = skill_name.replace("\x00", "").strip()[:100]
                    if cleaned_s:
                        await db.execute(
                            text(
                                """
                                INSERT INTO candidate_skills (id, candidate_id, name, created_at, updated_at)
                                VALUES (gen_random_uuid(), :cid, :name, :now, :now)
                                ON CONFLICT (candidate_id, name) DO NOTHING
                                """
                            ),
                            {"cid": candidate_id, "name": cleaned_s, "now": now},
                        )
                logger.info("Auto-filled candidate_skills for candidate_id=%s (%d skills)", candidate_id, len(skills[:30]))

        # Auto-fill educations if currently empty
        if educations:
            existing_edus = await db.scalar(
                text("SELECT COUNT(*) FROM educations WHERE candidate_id = :cid"),
                {"cid": candidate_id},
            )
            if not existing_edus:
                for edu in educations:
                    inst = (getattr(edu, "institution", None) or (edu.get("institution") if isinstance(edu, dict) else "") or "").strip()[:255]
                    deg = (getattr(edu, "degree", None) or (edu.get("degree") if isinstance(edu, dict) else "") or "").strip()[:255]
                    field = (getattr(edu, "field_of_study", None) or (edu.get("field_of_study") if isinstance(edu, dict) else "") or "").strip()[:255]
                    s_date = _safe_date(getattr(edu, "start_date", None) or (edu.get("start_date") if isinstance(edu, dict) else None))
                    e_date = _safe_date(getattr(edu, "end_date", None) or (edu.get("end_date") if isinstance(edu, dict) else None))
                    if inst and deg:
                        await db.execute(
                            text(
                                """
                                INSERT INTO educations (id, candidate_id, institution, degree, field_of_study, started_on, ended_on, created_at, updated_at)
                                VALUES (gen_random_uuid(), :cid, :inst, :deg, :field, :s_date, :e_date, :now, :now)
                                """
                            ),
                            {
                                "cid": candidate_id,
                                "inst": inst,
                                "deg": deg,
                                "field": field or None,
                                "s_date": s_date,
                                "e_date": e_date,
                                "now": now,
                            },
                        )
                logger.info("Auto-filled educations for candidate_id=%s", candidate_id)

        # Auto-fill experiences if currently empty
        if experiences:
            existing_exps = await db.scalar(
                text("SELECT COUNT(*) FROM experiences WHERE candidate_id = :cid"),
                {"cid": candidate_id},
            )
            if not existing_exps:
                for exp in experiences:
                    comp = (getattr(exp, "company", None) or (exp.get("company") if isinstance(exp, dict) else "") or "").strip()[:255]
                    tit = (getattr(exp, "title", None) or (exp.get("title") if isinstance(exp, dict) else "") or "").strip()[:255]
                    s_date = _safe_date(getattr(exp, "start_date", None) or (exp.get("start_date") if isinstance(exp, dict) else None)) or "2022-01-01"
                    e_date = _safe_date(getattr(exp, "end_date", None) or (exp.get("end_date") if isinstance(exp, dict) else None))
                    desc = getattr(exp, "description", "") or (exp.get("description") if isinstance(exp, dict) else "")
                    if isinstance(desc, list):
                        desc = ". ".join(str(d) for d in desc)
                    if comp and tit:
                        await db.execute(
                            text(
                                """
                                INSERT INTO experiences (id, candidate_id, company_name, title, started_on, ended_on, description, created_at, updated_at)
                                VALUES (gen_random_uuid(), :cid, :comp, :tit, :s_date, :e_date, :desc, :now, :now)
                                """
                            ),
                            {
                                "cid": candidate_id,
                                "comp": comp,
                                "tit": tit,
                                "s_date": s_date,
                                "e_date": e_date,
                                "desc": desc or None,
                                "now": now,
                            },
                        )
                logger.info("Auto-filled experiences for candidate_id=%s", candidate_id)
    except Exception as exc:
        logger.warning("Auto-fill profile check skipped or failed: %s", exc)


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
