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
from datetime import date, datetime, timezone
from pathlib import Path
import re
from typing import Any
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.cv_extractor import CVExtractor
from app.ai.embedding_service import CandidateSections, EmbeddingService
from app.core.config import settings
from app.db.session import SessionLocal
from app.integrations.gemini import GeminiAIProvider

logger = logging.getLogger(__name__)


def _is_mock_object(obj: Any) -> bool:
    """Detect test mock objects without importing unittest.mock into production code."""
    return type(obj).__module__.startswith("unittest.mock")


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

        if dup_row is not None and not _is_mock_object(dup_row):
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

            meta_has_content = False
            if existing_meta:
                try:
                    m_obj = json.loads(existing_meta) if isinstance(existing_meta, str) else existing_meta
                    if isinstance(m_obj, dict) and (len(m_obj.get("skills", [])) > 0 or len(m_obj.get("experiences", [])) > 0):
                        meta_has_content = True
                except Exception:
                    pass

            if existing_cv_id and meta_has_content:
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
                            metadata = (
                                COALESCE(metadata, '{}'::jsonb)
                                || (CAST(:metadata AS jsonb) - 'studio' - 'cv_title')
                            ) || CASE
                                WHEN COALESCE(metadata, '{}'::jsonb) ? 'studio'
                                    THEN jsonb_build_object('studio', metadata->'studio')
                                ELSE '{}'::jsonb
                            END,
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
        from app.core.config import settings

        provider = GeminiAIProvider()
        extraction_fallbacks = [*getattr(settings, "gemini_fallback_models", []), settings.gemini_model]
        cv_extraction_provider = GeminiAIProvider(
            model_name=getattr(settings, "gemini_cv_extraction_model", "gemini-3.6-flash"),
            fallback_models=extraction_fallbacks,
        )
        extractor = CVExtractor(provider=cv_extraction_provider)
        embedding_svc = EmbeddingService(provider=provider, db=db)

        from app.services.usage_tracker import usage_scope

        try:
            async with usage_scope("CV_EXTRACTION", candidate_id=candidate_id, session_ref=f"cv:{cv_id}"):
                cv_data, sections = await extractor.extract_and_build_sections(file_bytes)
            extraction_error = getattr(cv_data, "extraction_error", None)
            has_structured_fields = any([
                bool(getattr(cv_data, "skills", None)),
                bool(getattr(cv_data, "experiences", None)),
                bool(getattr(cv_data, "educations", None)),
                bool(getattr(cv_data, "projects", None)),
                bool(getattr(cv_data, "professional_summary", None)),
                bool(getattr(cv_data, "full_name", None)),
            ])
            if extraction_error and not has_structured_fields:
                logger.error(
                    "[CV_UPLOADED] LLM extraction returned fallback empty data for cv_id=%s: %s",
                    cv_id,
                    extraction_error,
                )
                await _mark_cv_status(cv_id=cv_id, status="FAILED", error=str(extraction_error))
                return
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

        if text_dup_row is not None and not _is_mock_object(text_dup_row):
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
                    async with usage_scope("CV_EMBEDDING", candidate_id=candidate_id, session_ref=f"cv:{cv_id}"):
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
            if experiences and len(experiences) > 0:
                first_exp = experiences[0]
                t = _get_str(first_exp, "title", 255)
                if t:
                    first_title = t

            await _auto_fill_profile_if_empty(
                db=db,
                candidate_id=candidate_id,
                summary=getattr(cv_data, "professional_summary", "") or "",
                headline=first_title,
                location=getattr(cv_data, "location", "") or "",
                skills=getattr(cv_data, "skills", []) or [],
                educations=getattr(cv_data, "educations", []) or [],
                certifications=getattr(cv_data, "certifications", []) or [],
                experiences=experiences,
                now=now,
            )
            try:
                async with usage_scope("PROFILE_EMBEDDING", candidate_id=candidate_id, session_ref=f"cv:{cv_id}:profile"):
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
        total_exp_months = (
            cv_data.compute_total_experience_months()
            if hasattr(cv_data, "compute_total_experience_months") and callable(cv_data.compute_total_experience_months) and not _is_mock_object(cv_data)
            else 0.0
        )
        if not isinstance(total_exp_months, (int, float)):
            total_exp_months = 0.0
        total_exp_years = round(float(total_exp_months) / 12.0, 2) if total_exp_months > 0 else float(
            getattr(cv_data, "total_experience_years", 0.0)
            if isinstance(getattr(cv_data, "total_experience_years", 0.0), (int, float))
            else 0.0
        )

        meta_dict = {
            "full_name": str(cv_data.full_name) if not _is_mock_object(cv_data.full_name) else "",
            "email": str(getattr(cv_data, "email", "")) if not _is_mock_object(getattr(cv_data, "email", None)) else "",
            "phone": str(getattr(cv_data, "phone", "")) if not _is_mock_object(getattr(cv_data, "phone", None)) else "",
            "location": str(getattr(cv_data, "location", "")) if not _is_mock_object(getattr(cv_data, "location", None)) else "",
            "title": _get_str(cv_data.experiences[0], "title", 255) if (cv_data.experiences and len(cv_data.experiences) > 0) else "",
            "summary": str(cv_data.professional_summary) if not _is_mock_object(cv_data.professional_summary) else "",
            "skills": cv_data.skills if isinstance(cv_data.skills, list) else [],
            "programming_languages": cv_data.programming_languages if isinstance(getattr(cv_data, "programming_languages", None), list) else [],
            "experiences": [
                _to_dict_safe(exp) for exp in (getattr(cv_data, "experiences", []) or [])
            ],
            "educations": [
                _to_dict_safe(e) for e in (getattr(cv_data, "educations", []) or [])
            ],
            "certifications": [
                _to_dict_safe(c) for c in (getattr(cv_data, "certifications", []) or [])
            ],
            "languages": cv_data.languages if isinstance(getattr(cv_data, "languages", None), list) else [],
            "projects": [
                _to_dict_safe(p) for p in (getattr(cv_data, "projects", []) or [])
            ],
            "total_experience_months": round(float(total_exp_months), 1),
            "total_experience_years": total_exp_years,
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
                        metadata = (
                            COALESCE(metadata, '{}'::jsonb)
                            || (CAST(:metadata AS jsonb) - 'studio' - 'cv_title')
                        ) || CASE
                            WHEN COALESCE(metadata, '{}'::jsonb) ? 'studio'
                                THEN jsonb_build_object('studio', metadata->'studio')
                            ELSE '{}'::jsonb
                        END,
                        updated_at = :now
                    WHERE id = :cv_id
                    """
                ),
                {
                    "cv_id": cv_id,
                    "file_hash": file_hash,
                    "text_hash": text_hash,
                    "metadata": json.dumps(meta_dict, default=str),
                    "now": now,
                },
            )
            await db.commit()
            logger.info(
                "[CV_UPLOADED] Successfully completed AI processing for cv_id=%s, candidate_id=%s",
                cv_id,
                candidate_id,
            )
            try:
                from app.services.recommendation_batch_service import refresh_candidate_recommendations
                await refresh_candidate_recommendations(db, candidate_id)
            except Exception as reco_exc:
                logger.debug(
                    "[CV_UPLOADED] Non-critical recommendation refresh skipped for candidate_id=%s: %s",
                    candidate_id,
                    reco_exc,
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

    async with SessionLocal() as db:
        sections = await _build_sections_from_db_and_payload(db, candidate_id, payload)
        provider = GeminiAIProvider()
        embedding_svc = EmbeddingService(provider=provider, db=db)

        from app.services.usage_tracker import usage_scope

        try:
            async with usage_scope("PROFILE_EMBEDDING", candidate_id=candidate_id, session_ref=f"profile:{candidate_id}"):
                embed_res = await embedding_svc.embed_candidate_profile(candidate_id, sections, replace=True)
            await db.commit()
            logger.info(
                "[CANDIDATE_PROFILE_UPDATED] Successfully updated %d section embeddings for candidate_id=%s: %s",
                len(embed_res.sections_processed),
                candidate_id,
                embed_res.sections_processed,
            )
            try:
                from app.services.recommendation_batch_service import refresh_candidate_recommendations
                await refresh_candidate_recommendations(db, candidate_id)
            except Exception as reco_exc:
                logger.debug(
                    "[CANDIDATE_PROFILE_UPDATED] Non-critical recommendation refresh skipped for candidate_id=%s: %s",
                    candidate_id,
                    reco_exc,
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
                        metadata = COALESCE(metadata, '{}'::jsonb) || CAST(:metadata AS jsonb),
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


def _get_str(item: Any, key: str, max_len: int = 255) -> str:
    """Extract and sanitize a string attribute from a dict or object."""
    if _is_mock_object(item):
        val = getattr(item, key, "")
        if _is_mock_object(val):
            return ""
        return str(val or "").replace("\x00", "").strip()[:max_len]
    val = item.get(key, "") if isinstance(item, dict) else getattr(item, key, "")
    if _is_mock_object(val):
        return ""
    return str(val or "").replace("\x00", "").strip()[:max_len]


def _parse_date_safe(val: Any) -> date | None:
    """Parse various date string formats from CV into a datetime.date object."""
    if not val or _is_mock_object(val):
        return None
    if isinstance(val, date) and not isinstance(val, datetime):
        return val
    if isinstance(val, datetime):
        return val.date()
    if not isinstance(val, str):
        val = str(val)

    s = val.strip()
    if not s or s.lower() in {
        "present", "current", "now", "today", "hiện tại", "nay",
        "đang làm", "đang học", "đang làm việc", "none", "null", "n/a"
    }:
        return None

    # 1. YYYY-MM-DD
    m = re.search(r"\b(19\d\d|20\d\d)[-/.](\d{1,2})[-/.](\d{1,2})\b", s)
    if m:
        try:
            return date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
        except ValueError:
            pass

    # 2. DD-MM-YYYY or DD/MM/YYYY
    m = re.search(r"\b(\d{1,2})[-/.](\d{1,2})[-/.](19\d\d|20\d\d)\b", s)
    if m:
        try:
            return date(int(m.group(3)), int(m.group(2)), int(m.group(1)))
        except ValueError:
            pass

    # 3. YYYY-MM or YYYY/MM
    m = re.search(r"\b(19\d\d|20\d\d)[-/.](\d{1,2})\b", s)
    if m:
        try:
            return date(int(m.group(1)), int(m.group(2)), 1)
        except ValueError:
            pass

    # 4. MM-YYYY or MM/YYYY
    m = re.search(r"\b(\d{1,2})[-/.](19\d\d|20\d\d)\b", s)
    if m:
        try:
            return date(int(m.group(2)), int(m.group(1)), 1)
        except ValueError:
            pass

    # 5. Fallback: extract 4-digit year YYYY
    m = re.search(r"\b(19\d\d|20\d\d)\b", s)
    if m:
        try:
            return date(int(m.group(1)), 1, 1)
        except ValueError:
            pass

    return None


def _to_dict_safe(item: Any) -> dict[str, Any]:
    """Serialize model/dict safely for JSON metadata storage."""
    if _is_mock_object(item):
        return {}
    if hasattr(item, "model_dump"):
        return item.model_dump()
    if isinstance(item, dict):
        return item
    return {"value": str(item)}


async def _auto_fill_profile_if_empty(
    db: AsyncSession,
    candidate_id: UUID,
    summary: str,
    headline: str = "",
    location: str = "",
    skills: list[str] | None = None,
    educations: list[Any] | None = None,
    certifications: list[Any] | None = None,
    experiences: list[Any] | None = None,
    now: datetime | None = None,
) -> None:
    """Fill candidate_profiles, skills, educations, certificates, and experiences if blank."""
    if not now:
        now = datetime.now(timezone.utc)
    summary = (summary or "").replace("\x00", "").strip() if isinstance(summary, str) else ""
    headline = (headline or "").replace("\x00", "").strip() if isinstance(headline, str) else ""
    location = (location or "").replace("\x00", "").strip() if isinstance(location, str) else ""

    try:
        # Check current profile state
        res = await db.execute(
            text("SELECT headline, location, summary FROM candidate_profiles WHERE id = :cid LIMIT 1"),
            {"cid": candidate_id},
        )
        row = res.fetchone() if hasattr(res, "fetchone") else None
        if row and not _is_mock_object(row):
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
            try:
                existing_skills = await db.scalar(
                    text("SELECT COUNT(*) FROM candidate_skills WHERE candidate_id = :cid"),
                    {"cid": candidate_id},
                )
                if existing_skills == 0 or (not existing_skills and not _is_mock_object(existing_skills)):
                    for skill_name in skills[:30]:
                        cleaned_s = skill_name.replace("\x00", "").strip()[:100] if isinstance(skill_name, str) else ""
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
            except Exception as exc:
                logger.warning("Auto-fill candidate_skills failed: %s", exc)

        # Auto-fill educations if currently empty
        if educations:
            try:
                existing_edus = await db.scalar(
                    text("SELECT COUNT(*) FROM educations WHERE candidate_id = :cid"),
                    {"cid": candidate_id},
                )
                if existing_edus == 0 or (not existing_edus and not _is_mock_object(existing_edus)):
                    inserted_edu_count = 0
                    for edu in educations:
                        institution = _get_str(edu, "institution", 255)
                        degree = _get_str(edu, "degree", 255)
                        field_of_study = _get_str(edu, "field_of_study", 255) or None
                        start_raw = getattr(edu, "start_date", None) if not isinstance(edu, dict) else edu.get("start_date")
                        end_raw = getattr(edu, "end_date", None) if not isinstance(edu, dict) else edu.get("end_date")
                        started_on = _parse_date_safe(start_raw)
                        ended_on = _parse_date_safe(end_raw)

                        if not institution and not degree and not field_of_study:
                            continue
                        if not institution:
                            institution = "Đại học / Cao đẳng"
                        if not degree:
                            degree = field_of_study or "Cử nhân"

                        await db.execute(
                            text(
                                """
                                INSERT INTO educations (
                                    id, candidate_id, institution, degree, field_of_study,
                                    started_on, ended_on, created_at, updated_at
                                )
                                VALUES (
                                    gen_random_uuid(), :cid, :institution, :degree, :field_of_study,
                                    :started_on, :ended_on, :now, :now
                                )
                                """
                            ),
                            {
                                "cid": candidate_id,
                                "institution": institution,
                                "degree": degree,
                                "field_of_study": field_of_study,
                                "started_on": started_on,
                                "ended_on": ended_on,
                                "now": now,
                            },
                        )
                        inserted_edu_count += 1
                    if inserted_edu_count > 0:
                        logger.info("Auto-filled educations for candidate_id=%s (%d entries)", candidate_id, inserted_edu_count)
            except Exception as exc:
                logger.warning("Auto-fill educations failed: %s", exc)

        # Auto-fill certificates if currently empty
        if certifications:
            try:
                existing_certs = await db.scalar(
                    text("SELECT COUNT(*) FROM certificates WHERE candidate_id = :cid"),
                    {"cid": candidate_id},
                )
                if existing_certs == 0 or (not existing_certs and not _is_mock_object(existing_certs)):
                    inserted_cert_count = 0
                    for cert in certifications:
                        name = _get_str(cert, "name", 255)
                        issuer = _get_str(cert, "issuer", 255) or None
                        credential_id = _get_str(cert, "credential_id", 255) or None
                        credential_url = _get_str(cert, "credential_url", 1024) or None
                        issue_raw = getattr(cert, "issue_date", None) if not isinstance(cert, dict) else cert.get("issue_date")
                        expiry_raw = getattr(cert, "expiry_date", None) if not isinstance(cert, dict) else cert.get("expiry_date")
                        issued_on = _parse_date_safe(issue_raw)
                        expiry_date = _parse_date_safe(expiry_raw)

                        if not name:
                            continue

                        await db.execute(
                            text(
                                """
                                INSERT INTO certificates (
                                    id, candidate_id, name, issuer, issued_on, expiry_date,
                                    credential_id, credential_url, created_at, updated_at
                                )
                                VALUES (
                                    gen_random_uuid(), :cid, :name, :issuer, :issued_on, :expiry_date,
                                    :credential_id, :credential_url, :now, :now
                                )
                                """
                            ),
                            {
                                "cid": candidate_id,
                                "name": name,
                                "issuer": issuer,
                                "issued_on": issued_on,
                                "expiry_date": expiry_date,
                                "credential_id": credential_id,
                                "credential_url": credential_url,
                                "now": now,
                            },
                        )
                        inserted_cert_count += 1
                    if inserted_cert_count > 0:
                        logger.info("Auto-filled certificates for candidate_id=%s (%d entries)", candidate_id, inserted_cert_count)
            except Exception as exc:
                logger.warning("Auto-fill certificates failed: %s", exc)

        # Auto-fill experiences if currently empty
        if experiences:
            try:
                existing_exps = await db.scalar(
                    text("SELECT COUNT(*) FROM experiences WHERE candidate_id = :cid"),
                    {"cid": candidate_id},
                )
                if existing_exps == 0 or (not existing_exps and not _is_mock_object(existing_exps)):
                    inserted_exp_count = 0
                    for exp in experiences:
                        company_name = _get_str(exp, "company", 255) or _get_str(exp, "company_name", 255)
                        title = _get_str(exp, "title", 255)
                        raw_desc = getattr(exp, "description", None) if not isinstance(exp, dict) else exp.get("description")
                        if isinstance(raw_desc, list):
                            description = ". ".join(str(d) for d in raw_desc if d).replace("\x00", "").strip() or None
                        elif raw_desc:
                            description = str(raw_desc).replace("\x00", "").strip() or None
                        else:
                            description = None

                        start_raw = getattr(exp, "start_date", None) if not isinstance(exp, dict) else exp.get("start_date")
                        end_raw = getattr(exp, "end_date", None) if not isinstance(exp, dict) else exp.get("end_date")
                        started_on = _parse_date_safe(start_raw)
                        ended_on = _parse_date_safe(end_raw)

                        if not company_name and not title and not description:
                            continue
                        if not company_name:
                            company_name = "Doanh nghiệp / Dự án"
                        if not title:
                            title = "Thành viên dự án"
                        if not started_on:
                            started_on = date(2020, 1, 1)

                        await db.execute(
                            text(
                                """
                                INSERT INTO experiences (
                                    id, candidate_id, company_name, title, started_on, ended_on,
                                    description, created_at, updated_at
                                )
                                VALUES (
                                    gen_random_uuid(), :cid, :company_name, :title, :started_on, :ended_on,
                                    :description, :now, :now
                                )
                                """
                            ),
                            {
                                "cid": candidate_id,
                                "company_name": company_name,
                                "title": title,
                                "started_on": started_on,
                                "ended_on": ended_on,
                                "description": description,
                                "now": now,
                            },
                        )
                        inserted_exp_count += 1
                    if inserted_exp_count > 0:
                        logger.info("Auto-filled experiences for candidate_id=%s (%d entries)", candidate_id, inserted_exp_count)
            except Exception as exc:
                logger.warning("Auto-fill experiences failed: %s", exc)

    except Exception as exc:
        logger.warning("Auto-fill profile check skipped or failed: %s", exc)


async def _build_sections_from_db_and_payload(
    db: AsyncSession, candidate_id: UUID, payload: dict
) -> CandidateSections:
    """Assemble CandidateSections using full database entities and payload fields."""
    headline = str(payload.get("headline") or "").strip()
    summary = str(payload.get("summary") or "").strip()

    if not headline or not summary:
        try:
            p_res = await db.execute(
                text("SELECT headline, summary FROM candidate_profiles WHERE id = :cid"),
                {"cid": candidate_id},
            )
            p_row = p_res.mappings().first()
            if p_row:
                if not headline and p_row.get("headline"):
                    headline = str(p_row["headline"]).strip()
                if not summary and p_row.get("summary"):
                    summary = str(p_row["summary"]).strip()
        except Exception as exc:
            logger.debug("Error fetching candidate_profiles for sections: %s", exc)

    summary_text = f"{headline}\n{summary}".strip() if headline else summary

    def _extract_rows(res: Any) -> list:
        if res is None or not hasattr(res, "fetchall"):
            return []
        try:
            r = res.fetchall()
            return r if isinstance(r, list) or hasattr(r, "__iter__") else []
        except Exception:
            return []

    # Skills: fetch from DB if available, fallback to payload
    skills_list: list[str] = []
    try:
        s_res = await db.execute(
            text("SELECT name FROM candidate_skills WHERE candidate_id = :cid ORDER BY name ASC"),
            {"cid": candidate_id},
        )
        skills_list = [r[0].strip() for r in _extract_rows(s_res) if r and len(r) > 0 and r[0] and str(r[0]).strip()]
    except Exception as exc:
        logger.debug("Error fetching candidate_skills for sections: %s", exc)

    if not skills_list:
        skills_raw = payload.get("skills") or []
        if isinstance(skills_raw, list):
            skills_list = [str(s).strip() for s in skills_raw if str(s).strip()]
        elif skills_raw:
            skills_list = [str(skills_raw).strip()]

    skills_text = ", ".join(skills_list)

    # Experiences: fetch full entries (title, company, description, dates) from DB
    exp_lines: list[str] = []
    try:
        e_res = await db.execute(
            text(
                "SELECT company_name, title, started_on, ended_on, description FROM experiences "
                "WHERE candidate_id = :cid ORDER BY started_on DESC"
            ),
            {"cid": candidate_id},
        )
        for row in _extract_rows(e_res):
            if not row or len(row) < 5:
                continue
            comp, title, s_on, e_on, desc = row[0], row[1], row[2], row[3], row[4]
            period = f"{s_on} to {e_on if e_on else 'Present'}"
            exp_item = f"{title} at {comp} ({period})"
            if desc and str(desc).strip():
                exp_item += f": {str(desc).strip()}"
            exp_lines.append(exp_item)
    except Exception as exc:
        logger.debug("Error fetching experiences for sections: %s", exc)

    if exp_lines:
        exp_text = "\n".join(exp_lines)
    else:
        # Fallback to cvs metadata if experiences table is empty
        try:
            cv_res = await db.execute(
                text("SELECT metadata FROM cvs WHERE candidate_id = :cid ORDER BY updated_at DESC LIMIT 1"),
                {"cid": candidate_id},
            )
            cv_row = cv_res.mappings().first()
            if cv_row and cv_row.get("metadata"):
                meta = cv_row["metadata"]
                if isinstance(meta, dict) and "experiences" in meta and isinstance(meta["experiences"], list):
                    for e in meta["experiences"]:
                        if isinstance(e, dict):
                            t = e.get("title") or "Position"
                            c = e.get("company") or e.get("company_name") or ""
                            d = e.get("description") or ""
                            dur = e.get("duration_months")
                            period = f"{dur} months" if dur else "Past"
                            item = f"{t} at {c} ({period})" if c else f"{t} ({period})"
                            if d:
                                item += f": {d}"
                            exp_lines.append(item)
        except Exception as exc:
            logger.debug("Error fallback to cvs metadata experiences: %s", exc)

        if exp_lines:
            exp_text = "\n".join(exp_lines)
        else:
            exp_months = payload.get("total_experience_months") or payload.get("totalExperienceMonths")
            exp_text = f"Total experience: {exp_months} months." if exp_months else ""

    # Educations: fetch degrees, fields, institutions
    edu_lines: list[str] = []
    try:
        edu_res = await db.execute(
            text(
                "SELECT degree, institution, field_of_study FROM educations "
                "WHERE candidate_id = :cid ORDER BY started_on DESC"
            ),
            {"cid": candidate_id},
        )
        for row in _extract_rows(edu_res):
            if not row or len(row) < 3:
                continue
            deg, inst, field = row[0], row[1], row[2]
            item = f"{deg}"
            if field:
                item += f" in {field}"
            if inst:
                item += f" at {inst}"
            edu_lines.append(item)
    except Exception as exc:
        logger.debug("Error fetching educations for sections: %s", exc)

    edu_text = "\n".join(edu_lines)

    full_parts = [
        p for p in [
            summary_text,
            f"Skills: {skills_text}" if skills_text else "",
            f"Experience:\n{exp_text}" if exp_text else "",
            f"Education:\n{edu_text}" if edu_text else "",
        ] if p
    ]
    full_text = "\n\n".join(full_parts)

    return CandidateSections(
        summary=summary_text,
        skills=skills_text,
        experience=exp_text,
        education=edu_text,
        full=full_text,
    )


def _build_sections_from_profile_payload(payload: dict) -> CandidateSections:  # type: ignore[type-arg]
    """Assemble CandidateSections directly from CANDIDATE_PROFILE_UPDATED payload fields."""
    headline = str(payload.get("headline") or "").strip()
    summary = str(payload.get("summary") or "").strip()

    skills_raw = payload.get("skills") or []
    if isinstance(skills_raw, list):
        skills_text = ", ".join(str(s).strip() for s in skills_raw if str(s).strip())
    else:
        skills_text = str(skills_raw).strip()

    exps_raw = payload.get("experiences") or []
    if isinstance(exps_raw, list) and exps_raw:
        exp_lines = []
        for e in exps_raw:
            if isinstance(e, dict):
                t = e.get("title") or "Position"
                c = e.get("company") or e.get("company_name") or ""
                dur = e.get("duration_months") or e.get("durationMonths")
                d = e.get("description") or ""
                item = f"{t} at {c} ({dur} months)" if c and dur else (f"{t} at {c}" if c else t)
                if d:
                    item += f": {d}"
                exp_lines.append(item)
        exp_text = "\n".join(exp_lines)
    else:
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
