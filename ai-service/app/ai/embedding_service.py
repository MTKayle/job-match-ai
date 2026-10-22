"""Embedding service – generate and store per-section vector embeddings.

Design decisions:
- **Section-based storage**: each logical section (e.g. "skills", "experience")
  gets its own row so that cosine search can target specific dimensions.
- **Upsert semantics**: existing rows for (entity_id, section) are deleted and
  re-inserted so re-processing a CV/JD is idempotent.
- **Batch parallelism**: all sections for a single entity are embedded
  concurrently via ``asyncio.gather`` to minimise wall-clock latency.
- **Task type**: RETRIEVAL_DOCUMENT during indexing; callers querying the DB
  should embed the query text with RETRIEVAL_QUERY.
"""

from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass, field
from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import (
    CandidateEmbedding,
    CandidateProfileEmbedding,
    CvEmbedding,
    JobEmbedding,
)
from app.integrations.providers import AIProvider

if TYPE_CHECKING:
    pass

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Public section constants
# ---------------------------------------------------------------------------

#: Sections that are extracted for a candidate profile.
CANDIDATE_SECTIONS: tuple[str, ...] = (
    "summary",          # professional summary / objective
    "skills",           # technical & soft skills
    "experience",       # work history (aggregated)
    "education",        # academic background
    "certifications",   # licenses / certs
    "projects",         # side-projects / open-source
    "full",             # full CV text (catch-all for holistic matching)
)

#: Sections that are extracted for a job posting.
JOB_SECTIONS: tuple[str, ...] = (
    "title",            # job title only
    "summary",          # role overview / company pitch
    "responsibilities", # day-to-day duties
    "requirements",     # must-have qualifications
    "preferred",        # nice-to-have qualifications
    "benefits",         # compensation & perks
    "full",             # full JD text
)


# ---------------------------------------------------------------------------
# Input data containers
# ---------------------------------------------------------------------------

@dataclass
class CandidateSections:
    """Parsed sections from a candidate's CV.

    Fields left as empty strings are skipped during embedding generation –
    the service will not create empty vectors.
    """
    summary: str = ""
    skills: str = ""
    experience: str = ""
    education: str = ""
    certifications: str = ""
    projects: str = ""
    full: str = ""

    def to_dict(self) -> dict[str, str]:
        return {
            "summary": self.summary,
            "skills": self.skills,
            "experience": self.experience,
            "education": self.education,
            "certifications": self.certifications,
            "projects": self.projects,
            "full": self.full,
        }


@dataclass
class JobSections:
    """Parsed sections from a job description.

    Fields left as empty strings are skipped.
    """
    title: str = ""
    summary: str = ""
    responsibilities: str = ""
    requirements: str = ""
    preferred: str = ""
    benefits: str = ""
    full: str = ""

    def to_dict(self) -> dict[str, str]:
        return {
            "title": self.title,
            "summary": self.summary,
            "responsibilities": self.responsibilities,
            "requirements": self.requirements,
            "preferred": self.preferred,
            "benefits": self.benefits,
            "full": self.full,
        }


# ---------------------------------------------------------------------------
# Result containers
# ---------------------------------------------------------------------------

@dataclass
class EmbeddingResult:
    """Summary of a single embedding operation."""
    entity_id: UUID
    entity_type: str          # "candidate" | "job"
    sections_processed: list[str] = field(default_factory=list)
    sections_skipped: list[str] = field(default_factory=list)
    model_name: str = ""


# ---------------------------------------------------------------------------
# EmbeddingService
# ---------------------------------------------------------------------------

class EmbeddingService:
    """Generate and persist per-section embeddings for candidates and jobs.

    Usage::

        svc = EmbeddingService(provider=GeminiAIProvider(), db=session)
        result = await svc.embed_candidate(candidate_id, sections)
        result = await svc.embed_job(job_id, sections)
    """

    def __init__(self, provider: AIProvider, db: AsyncSession) -> None:
        self._provider = provider
        self._db = db

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    async def embed_candidate_profile(
        self,
        candidate_id: UUID,
        sections: CandidateSections,
        *,
        replace: bool = True,
    ) -> EmbeddingResult:
        """Generate and store embeddings for candidate profile (used for Recommendations & Browsing).

        Args:
            candidate_id: UUID of the candidate_profiles row.
            sections: Pre-parsed section texts from profile or initial CV.
            replace: If True, existing embeddings in candidate_profile_embeddings
                (and legacy candidate_embeddings) are deleted before insertion.

        Returns:
            EmbeddingResult summarising which sections were processed.
        """
        section_map = {k: v for k, v in sections.to_dict().items() if v.strip()}
        result = EmbeddingResult(
            entity_id=candidate_id,
            entity_type="candidate",
            sections_skipped=[k for k, v in sections.to_dict().items() if not v.strip()],
        )

        if not section_map:
            logger.warning(
                "embed_candidate_profile(%s): all sections are empty – nothing to do.",
                candidate_id,
            )
            return result

        if replace:
            await self._delete_candidate_profile_embeddings(candidate_id)
            await self._delete_candidate_embeddings(candidate_id)

        embeddings = await self._embed_sections(section_map)
        model_name = self._provider.embedding_model  # type: ignore[attr-defined]

        # Insert into candidate_profile_embeddings and populate legacy candidate_embeddings for compatibility
        profile_rows = [
            CandidateProfileEmbedding(
                candidate_id=candidate_id,
                section=section,
                source_text=text,
                embedding=vector,
                model_name=model_name,
            )
            for section, (text, vector) in embeddings.items()
        ]
        legacy_rows = [
            CandidateEmbedding(
                candidate_id=candidate_id,
                section=section,
                source_text=text,
                embedding=vector,
                model_name=model_name,
            )
            for section, (text, vector) in embeddings.items()
        ]
        self._db.add_all(profile_rows + legacy_rows)
        await self._db.flush()

        result.sections_processed = list(embeddings.keys())
        result.model_name = model_name
        logger.info(
            "embed_candidate_profile(%s): stored %d section embeddings %s",
            candidate_id,
            len(profile_rows),
            result.sections_processed,
        )
        return result

    async def embed_cv(
        self,
        cv_id: UUID,
        candidate_id: UUID,
        sections: CandidateSections,
        *,
        replace: bool = True,
    ) -> EmbeddingResult:
        """Generate and store embeddings for a specific uploaded CV (used for Application matching).

        Args:
            cv_id: UUID of the cvs row.
            candidate_id: UUID of the candidate_profiles row.
            sections: Pre-parsed section texts from the CV document.
            replace: If True, existing embeddings for this cv_id in cv_embeddings
                are deleted before inserting new ones.

        Returns:
            EmbeddingResult summarising which sections were processed.
        """
        section_map = {k: v for k, v in sections.to_dict().items() if v.strip()}
        result = EmbeddingResult(
            entity_id=cv_id,
            entity_type="cv",
            sections_skipped=[k for k, v in sections.to_dict().items() if not v.strip()],
        )

        if not section_map:
            logger.warning("embed_cv(%s): all sections are empty – nothing to do.", cv_id)
            return result

        if replace:
            await self._delete_cv_embeddings(cv_id)

        embeddings = await self._embed_sections(section_map)
        model_name = self._provider.embedding_model  # type: ignore[attr-defined]

        rows = [
            CvEmbedding(
                cv_id=cv_id,
                candidate_id=candidate_id,
                section=section,
                source_text=text,
                embedding=vector,
                model_name=model_name,
            )
            for section, (text, vector) in embeddings.items()
        ]
        self._db.add_all(rows)
        await self._db.flush()

        result.sections_processed = list(embeddings.keys())
        result.model_name = model_name
        logger.info(
            "embed_cv(cv_id=%s, candidate_id=%s): stored %d section embeddings %s",
            cv_id,
            candidate_id,
            len(rows),
            result.sections_processed,
        )
        return result

    async def embed_candidate(
        self,
        candidate_id: UUID,
        sections: CandidateSections,
        *,
        replace: bool = True,
    ) -> EmbeddingResult:
        """Generate and store embeddings for candidate profile.

        Note: Delegates to embed_candidate_profile. Maintained for backwards compatibility.
        """
        return await self.embed_candidate_profile(candidate_id, sections, replace=replace)

    async def embed_job(
        self,
        job_id: UUID,
        sections: JobSections,
        *,
        replace: bool = True,
    ) -> EmbeddingResult:
        """Generate and store embeddings for all non-empty job sections.

        Args:
            job_id: UUID of the jobs row.
            sections: Pre-parsed section texts from the JD.
            replace: If True (default), existing embeddings for this job are
                deleted before inserting new ones (idempotent upsert).

        Returns:
            EmbeddingResult summarising which sections were processed.
        """
        section_map = {k: v for k, v in sections.to_dict().items() if v.strip()}
        result = EmbeddingResult(
            entity_id=job_id,
            entity_type="job",
            sections_skipped=[k for k, v in sections.to_dict().items() if not v.strip()],
        )

        if not section_map:
            logger.warning("embed_job(%s): all sections are empty – nothing to do.", job_id)
            return result

        if replace:
            await self._delete_job_embeddings(job_id)

        embeddings = await self._embed_sections(section_map)
        model_name = self._provider.embedding_model  # type: ignore[attr-defined]

        rows = [
            JobEmbedding(
                job_id=job_id,
                section=section,
                source_text=text,
                embedding=vector,
                model_name=model_name,
            )
            for section, (text, vector) in embeddings.items()
        ]
        self._db.add_all(rows)
        await self._db.flush()

        result.sections_processed = list(embeddings.keys())
        result.model_name = model_name
        logger.info(
            "embed_job(%s): stored %d section embeddings %s",
            job_id,
            len(rows),
            result.sections_processed,
        )
        return result

    # ------------------------------------------------------------------
    # Read helpers (used by matching layer)
    # ------------------------------------------------------------------

    async def get_candidate_embeddings(
        self,
        candidate_id: UUID,
        sections: list[str] | None = None,
    ) -> dict[str, list[float]]:
        """Retrieve stored embeddings for a candidate, keyed by section name.

        Args:
            candidate_id: UUID of the candidate.
            sections: Optional whitelist of section names to fetch. If None,
                all stored sections are returned.

        Returns:
            ``{section: vector}`` mapping.
        """
        stmt = select(CandidateEmbedding).where(
            CandidateEmbedding.candidate_id == candidate_id
        )
        if sections:
            stmt = stmt.where(CandidateEmbedding.section.in_(sections))
        rows = (await self._db.execute(stmt)).scalars().all()
        return {row.section: list(row.embedding) for row in rows}

    async def get_job_embeddings(
        self,
        job_id: UUID,
        sections: list[str] | None = None,
    ) -> dict[str, list[float]]:
        """Retrieve stored embeddings for a job, keyed by section name.

        Args:
            job_id: UUID of the job.
            sections: Optional whitelist of section names to fetch. If None,
                all stored sections are returned.

        Returns:
            ``{section: vector}`` mapping.
        """
        stmt = select(JobEmbedding).where(JobEmbedding.job_id == job_id)
        if sections:
            stmt = stmt.where(JobEmbedding.section.in_(sections))
        rows = (await self._db.execute(stmt)).scalars().all()
        return {row.section: list(row.embedding) for row in rows}

    async def get_candidate_profile_embeddings(
        self,
        candidate_id: UUID,
        sections: list[str] | None = None,
    ) -> dict[str, list[float]]:
        """Retrieve stored embeddings for a candidate profile, keyed by section name."""
        stmt = select(CandidateProfileEmbedding).where(
            CandidateProfileEmbedding.candidate_id == candidate_id
        )
        if sections:
            stmt = stmt.where(CandidateProfileEmbedding.section.in_(sections))
        rows = (await self._db.execute(stmt)).scalars().all()
        return {row.section: list(row.embedding) for row in rows}

    async def get_cv_embeddings(
        self,
        cv_id: UUID,
        sections: list[str] | None = None,
    ) -> dict[str, list[float]]:
        """Retrieve stored embeddings for a specific CV, keyed by section name."""
        stmt = select(CvEmbedding).where(CvEmbedding.cv_id == cv_id)
        if sections:
            stmt = stmt.where(CvEmbedding.section.in_(sections))
        rows = (await self._db.execute(stmt)).scalars().all()
        return {row.section: list(row.embedding) for row in rows}

    # ------------------------------------------------------------------
    # Private helpers
    # ------------------------------------------------------------------

    async def _embed_sections(
        self, section_map: dict[str, str]
    ) -> dict[str, tuple[str, list[float]]]:
        """Embed all sections concurrently.

        Returns:
            ``{section: (source_text, vector)}`` for all successful sections.
        """
        sections = list(section_map.keys())
        texts = [section_map[s] for s in sections]

        async def _embed_one(text: str) -> list[float]:
            return await self._provider.generate_embedding(
                text, task_type="RETRIEVAL_DOCUMENT"
            )

        vectors: list[list[float] | BaseException] = list(
            await asyncio.gather(*[_embed_one(t) for t in texts], return_exceptions=True)
        )

        result: dict[str, tuple[str, list[float]]] = {}
        for section, text, vector in zip(sections, texts, vectors):
            if isinstance(vector, BaseException):
                logger.error(
                    "_embed_sections: failed to embed section '%s': %s", section, vector
                )
                # Skip failed section rather than aborting the entire batch
                continue
            result[section] = (text, vector)

        return result

    async def _delete_candidate_profile_embeddings(self, candidate_id: UUID) -> None:
        stmt = delete(CandidateProfileEmbedding).where(
            CandidateProfileEmbedding.candidate_id == candidate_id
        )
        await self._db.execute(stmt)

    async def _delete_cv_embeddings(self, cv_id: UUID) -> None:
        stmt = delete(CvEmbedding).where(CvEmbedding.cv_id == cv_id)
        await self._db.execute(stmt)

    async def _delete_candidate_embeddings(self, candidate_id: UUID) -> None:
        stmt = delete(CandidateEmbedding).where(
            CandidateEmbedding.candidate_id == candidate_id
        )
        await self._db.execute(stmt)

    async def _delete_job_embeddings(self, job_id: UUID) -> None:
        stmt = delete(JobEmbedding).where(JobEmbedding.job_id == job_id)
        await self._db.execute(stmt)


# ---------------------------------------------------------------------------
# Factory / DI helper
# ---------------------------------------------------------------------------

def make_embedding_service(provider: AIProvider, db: AsyncSession) -> EmbeddingService:
    """Convenience factory for use with FastAPI Depends."""
    return EmbeddingService(provider=provider, db=db)
