"""Unit tests for P4-1 Kafka cv-events consumer and handler.

Tests:
1. _build_sections_from_profile_payload section assembly.
2. handle_cv_uploaded:
   - Missing IDs guard.
   - File not found -> marks status FAILED.
   - Happy path -> parses PDF, stores candidate embeddings, marks status COMPLETED.
3. handle_candidate_profile_updated:
   - Missing ID guard.
   - Happy path -> directly updates candidate embeddings without LLM calls.
4. Consumer message routing and error resilience.
"""

from datetime import date
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest

from app.ai.cv_extractor import CVExtractedData, EducationEntry, CertificationEntry, WorkExperience
from app.ai.embedding_service import CandidateSections, EmbeddingResult
from app.kafka.cv_event_handler import (
    _auto_fill_profile_if_empty,
    _build_sections_from_profile_payload,
    _parse_date_safe,
    handle_candidate_profile_updated,
    handle_cv_uploaded,
)
from app.kafka.cv_events_consumer import _handle_message


# ---------------------------------------------------------------------------
# Test _build_sections_from_profile_payload
# ---------------------------------------------------------------------------


class TestBuildSectionsFromProfilePayload:
    def test_full_payload_assembly(self) -> None:
        payload = {
            "headline": "Senior Python Developer",
            "summary": "10 years experience building scalable systems.",
            "skills": ["Python", "FastAPI", "Kafka", "PostgreSQL"],
            "total_experience_months": 120,
        }
        sections = _build_sections_from_profile_payload(payload)
        assert isinstance(sections, CandidateSections)
        assert "Senior Python Developer" in sections.summary
        assert "10 years experience" in sections.summary
        assert "Python, FastAPI, Kafka, PostgreSQL" in sections.skills
        assert "120 months" in sections.experience
        assert "Senior Python Developer" in sections.full
        assert "Skills: Python, FastAPI, Kafka, PostgreSQL" in sections.full

    def test_empty_payload_assembly(self) -> None:
        sections = _build_sections_from_profile_payload({})
        assert sections.summary == ""
        assert sections.skills == ""
        assert sections.experience == ""
        assert sections.full == ""


# ---------------------------------------------------------------------------
# Test handle_cv_uploaded
# ---------------------------------------------------------------------------


class TestHandleCvUploaded:
    @pytest.mark.asyncio
    async def test_missing_ids_skips(self) -> None:
        """When candidate_id or cv_id is missing, logs and returns."""
        await handle_cv_uploaded({})
        await handle_cv_uploaded({"candidate_id": str(uuid4())})
        await handle_cv_uploaded({"cv_id": str(uuid4())})

    @pytest.mark.asyncio
    async def test_file_not_found_marks_failed(self) -> None:
        cid = uuid4()
        cv_id = uuid4()
        payload = {
            "candidate_id": str(cid),
            "cv_id": str(cv_id),
            "object_key": "non_existent.pdf",
        }

        with (
            patch("app.kafka.cv_event_handler.resolve_file_bytes", return_value=None),
            patch("app.kafka.cv_event_handler._mark_cv_status", new_callable=AsyncMock) as mock_mark,
        ):
            await handle_cv_uploaded(payload)
            mock_mark.assert_awaited_once_with(cv_id=cv_id, status="FAILED", error="File not found or empty")

    @pytest.mark.asyncio
    async def test_happy_path_parses_embeds_and_updates(self) -> None:
        cid = uuid4()
        cv_id = uuid4()
        payload = {
            "candidate_id": str(cid),
            "cv_id": str(cv_id),
            "object_key": "cvs/test.pdf",
        }

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(return_value=MagicMock(fetchone=MagicMock(return_value=None)))
        mock_db.commit = AsyncMock()
        mock_db.rollback = AsyncMock()

        mock_session_cm = AsyncMock()
        mock_session_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_session_cm.__aexit__ = AsyncMock(return_value=False)

        mock_cv_data = MagicMock(spec=CVExtractedData)
        mock_cv_data.full_name = "Jane Doe"
        mock_cv_data.skills = ["Python", "Docker"]
        mock_cv_data.experiences = [MagicMock()]
        mock_cv_data.educations = [MagicMock()]
        mock_cv_data.professional_summary = "Experienced software engineer."

        mock_sections = MagicMock(spec=CandidateSections)

        mock_extractor = AsyncMock()
        mock_extractor.extract_and_build_sections = AsyncMock(
            return_value=(mock_cv_data, mock_sections)
        )

        mock_embed_res = MagicMock(spec=EmbeddingResult)
        mock_embed_res.sections_processed = ["summary", "skills", "full"]

        mock_embedding_svc = AsyncMock()
        mock_embedding_svc.embed_cv = AsyncMock(return_value=mock_embed_res)
        mock_embedding_svc.embed_candidate_profile = AsyncMock(return_value=mock_embed_res)

        with (
            patch("app.kafka.cv_event_handler.resolve_file_bytes", return_value=b"%PDF-1.4 fake"),
            patch("app.kafka.cv_event_handler.SessionLocal", return_value=mock_session_cm),
            patch("app.kafka.cv_event_handler.GeminiAIProvider", return_value=MagicMock()),
            patch("app.kafka.cv_event_handler.CVExtractor", return_value=mock_extractor),
            patch(
                "app.kafka.cv_event_handler.EmbeddingService", return_value=mock_embedding_svc
            ),
        ):
            await handle_cv_uploaded(payload)

        mock_extractor.extract_and_build_sections.assert_awaited_once_with(b"%PDF-1.4 fake")
        mock_embedding_svc.embed_cv.assert_awaited_once_with(cv_id, cid, mock_sections, replace=True)
        mock_embedding_svc.embed_candidate_profile.assert_awaited_once_with(cid, mock_sections, replace=True)
        mock_db.commit.assert_awaited()

    @pytest.mark.asyncio
    async def test_subsequent_cv_skips_profile_auto_fill(self) -> None:
        """When candidate already has >=1 CV, only embed_cv is called, profile is preserved."""
        cid = uuid4()
        cv_id = uuid4()
        payload = {
            "candidate_id": str(cid),
            "cv_id": str(cv_id),
            "object_key": "cvs/second_cv.pdf",
        }

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(return_value=MagicMock(fetchone=MagicMock(return_value=None)))
        mock_db.scalar = AsyncMock(return_value=1)  # Prior CV count = 1
        mock_db.commit = AsyncMock()

        mock_session_cm = AsyncMock()
        mock_session_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_session_cm.__aexit__ = AsyncMock(return_value=False)

        mock_cv_data = MagicMock(spec=CVExtractedData)
        mock_cv_data.full_name = "Jane Doe"
        mock_cv_data.skills = ["Go", "Kubernetes"]
        mock_cv_data.experiences = []
        mock_cv_data.educations = []
        mock_cv_data.professional_summary = "Golang Backend Developer."

        mock_sections = MagicMock(spec=CandidateSections)

        mock_extractor = AsyncMock()
        mock_extractor.extract_and_build_sections = AsyncMock(
            return_value=(mock_cv_data, mock_sections)
        )

        mock_embed_res = MagicMock(spec=EmbeddingResult)
        mock_embed_res.sections_processed = ["skills", "full"]

        mock_embedding_svc = AsyncMock()
        mock_embedding_svc.embed_cv = AsyncMock(return_value=mock_embed_res)
        mock_embedding_svc.embed_candidate_profile = AsyncMock()

        with (
            patch("app.kafka.cv_event_handler.resolve_file_bytes", return_value=b"%PDF-1.4 second"),
            patch("app.kafka.cv_event_handler.SessionLocal", return_value=mock_session_cm),
            patch("app.kafka.cv_event_handler.GeminiAIProvider", return_value=MagicMock()),
            patch("app.kafka.cv_event_handler.CVExtractor", return_value=mock_extractor),
            patch(
                "app.kafka.cv_event_handler.EmbeddingService", return_value=mock_embedding_svc
            ),
        ):
            await handle_cv_uploaded(payload)

        # CV is embedded
        mock_embedding_svc.embed_cv.assert_awaited_once_with(cv_id, cid, mock_sections, replace=True)
        # Profile is preserved (not embedded or overwritten)
        mock_embedding_svc.embed_candidate_profile.assert_not_called()

    @pytest.mark.asyncio
    async def test_binary_deduplication_skips_extractor_and_copies_embeddings(self) -> None:
        """Exact file SHA-256 match skips LLM extractor & embedding service completely."""
        cid = uuid4()
        cv_id = uuid4()
        existing_cv_id = uuid4()
        payload = {
            "candidate_id": str(cid),
            "cv_id": str(cv_id),
            "object_key": "cvs/duplicate.pdf",
        }

        # Mock db.execute to return existing_cv_id for Layer 1 binary check
        mock_db = AsyncMock()
        mock_cursor = MagicMock()
        mock_cursor.fetchone.return_value = (existing_cv_id, {"skills": ["Java"]}, "text_hash_123")
        mock_db.execute = AsyncMock(return_value=mock_cursor)
        mock_db.commit = AsyncMock()

        mock_session_cm = AsyncMock()
        mock_session_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_session_cm.__aexit__ = AsyncMock(return_value=False)

        mock_extractor = AsyncMock()
        mock_embedding_svc = AsyncMock()

        with (
            patch("app.kafka.cv_event_handler.resolve_file_bytes", return_value=b"%PDF-1.4 duplicate"),
            patch("app.kafka.cv_event_handler.SessionLocal", return_value=mock_session_cm),
            patch("app.kafka.cv_event_handler.GeminiAIProvider", return_value=MagicMock()),
            patch("app.kafka.cv_event_handler.CVExtractor", return_value=mock_extractor),
            patch(
                "app.kafka.cv_event_handler.EmbeddingService", return_value=mock_embedding_svc
            ),
        ):
            await handle_cv_uploaded(payload)

        # LLM extractor was NEVER called (0 tokens!)
        mock_extractor.extract_and_build_sections.assert_not_called()
        # Embedding service was NEVER called
        mock_embedding_svc.embed_cv.assert_not_called()
        mock_embedding_svc.embed_candidate_profile.assert_not_called()
        # Committed changes (copied embeddings & marked completed)
        mock_db.commit.assert_awaited()


# ---------------------------------------------------------------------------
# Test handle_candidate_profile_updated
# ---------------------------------------------------------------------------


class TestHandleCandidateProfileUpdated:
    @pytest.mark.asyncio
    async def test_missing_candidate_id_skips(self) -> None:
        await handle_candidate_profile_updated({})

    @pytest.mark.asyncio
    async def test_happy_path_re_embeds_without_llm(self) -> None:
        cid = uuid4()
        payload = {
            "candidate_id": str(cid),
            "headline": "Lead Architect",
            "summary": "Cloud native architect.",
            "skills": ["Kubernetes", "AWS"],
            "total_experience_months": 96,
        }

        mock_db = AsyncMock()
        mock_db.commit = AsyncMock()

        mock_session_cm = AsyncMock()
        mock_session_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_session_cm.__aexit__ = AsyncMock(return_value=False)

        mock_embed_res = MagicMock(spec=EmbeddingResult)
        mock_embed_res.sections_processed = ["summary", "skills", "experience", "full"]

        mock_embedding_svc = AsyncMock()
        mock_embedding_svc.embed_candidate_profile = AsyncMock(return_value=mock_embed_res)

        with (
            patch("app.kafka.cv_event_handler.SessionLocal", return_value=mock_session_cm),
            patch("app.kafka.cv_event_handler.GeminiAIProvider", return_value=MagicMock()),
            patch(
                "app.kafka.cv_event_handler.EmbeddingService", return_value=mock_embedding_svc
            ),
        ):
            await handle_candidate_profile_updated(payload)

        mock_embedding_svc.embed_candidate_profile.assert_awaited_once()
        args = mock_embedding_svc.embed_candidate_profile.call_args[0]
        assert args[0] == cid
        sections: CandidateSections = args[1]
        assert "Lead Architect" in sections.summary
        assert "Kubernetes, AWS" in sections.skills
        mock_db.commit.assert_awaited()


# ---------------------------------------------------------------------------
# Test consumer message routing
# ---------------------------------------------------------------------------


class TestCvConsumerMessageRouting:
    def _make_msg(self, event_type: str, candidate_id: str = "cid-123") -> MagicMock:
        msg = MagicMock()
        msg.value = {"event_type": event_type, "candidate_id": candidate_id}
        msg.partition = 0
        msg.offset = 10
        return msg

    @pytest.mark.asyncio
    async def test_routes_cv_uploaded(self) -> None:
        consumer = AsyncMock()
        msg = self._make_msg("CV_UPLOADED")

        with patch(
            "app.kafka.cv_events_consumer.handle_cv_uploaded", new_callable=AsyncMock
        ) as mock_handler:
            await _handle_message(consumer, msg)
            mock_handler.assert_awaited_once_with(msg.value)

        consumer.commit.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_routes_profile_updated(self) -> None:
        consumer = AsyncMock()
        msg = self._make_msg("CANDIDATE_PROFILE_UPDATED")

        with patch(
            "app.kafka.cv_events_consumer.handle_candidate_profile_updated", new_callable=AsyncMock
        ) as mock_handler:
            await _handle_message(consumer, msg)
            mock_handler.assert_awaited_once_with(msg.value)

        consumer.commit.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_unknown_event_type_commits_and_skips(self) -> None:
        consumer = AsyncMock()
        msg = self._make_msg("UNKNOWN_CV_EVENT")

        await _handle_message(consumer, msg)
        consumer.commit.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_handler_error_commits_anyway(self) -> None:
        consumer = AsyncMock()
        msg = self._make_msg("CV_UPLOADED")

        with patch(
            "app.kafka.cv_events_consumer.handle_cv_uploaded",
            new_callable=AsyncMock,
            side_effect=RuntimeError("disk failure"),
        ):
            await _handle_message(consumer, msg)

        consumer.commit.assert_awaited_once()


# ---------------------------------------------------------------------------
# Test auto-fill profile for educations, certificates, and experiences
# ---------------------------------------------------------------------------


class TestAutoFillProfileAndDateParsing:
    def test_parse_date_safe(self) -> None:
        assert _parse_date_safe("2021-08-15") == date(2021, 8, 15)
        assert _parse_date_safe("15/08/2021") == date(2021, 8, 15)
        assert _parse_date_safe("15-08-2021") == date(2021, 8, 15)
        assert _parse_date_safe("2021-08") == date(2021, 8, 1)
        assert _parse_date_safe("08/2021") == date(2021, 8, 1)
        assert _parse_date_safe("2021") == date(2021, 1, 1)
        assert _parse_date_safe("Present") is None
        assert _parse_date_safe("Hiện tại") is None
        assert _parse_date_safe("now") is None
        assert _parse_date_safe("") is None
        assert _parse_date_safe(None) is None

    @pytest.mark.asyncio
    async def test_auto_fill_inserts_educations_and_certificates(self) -> None:
        cid = uuid4()
        mock_db = AsyncMock()

        # Mock SELECT queries to return 0 existing records
        mock_db.scalar = AsyncMock(return_value=0)
        mock_db.execute = AsyncMock(return_value=MagicMock(fetchone=MagicMock(return_value=None)))

        edus = [
            EducationEntry(
                institution="Đại học Bách Khoa Hà Nội",
                degree="Kỹ sư",
                field_of_study="Công nghệ Thông tin",
                start_date="2018-09",
                end_date="2023-06",
            )
        ]
        certs = [
            CertificationEntry(
                name="AWS Certified Solutions Architect",
                issuer="Amazon Web Services",
                issue_date="2023-11",
                credential_id="AWS-123456",
            )
        ]
        exps = [
            WorkExperience(
                company="Tech Corp",
                title="Software Engineer",
                start_date="2023-07",
                end_date="Present",
                description="Built microservices in Python",
            )
        ]

        await _auto_fill_profile_if_empty(
            db=mock_db,
            candidate_id=cid,
            summary="Experienced dev",
            headline="Backend Developer",
            location="Hanoi",
            skills=["Python", "FastAPI"],
            educations=edus,
            certifications=certs,
            experiences=exps,
        )

        # Inspect calls to execute to verify INSERT INTO educations, certificates, experiences
        executed_sqls = [call.args[0].text if hasattr(call.args[0], "text") else str(call.args[0]) for call in mock_db.execute.call_args_list]

        assert any("INSERT INTO educations" in sql for sql in executed_sqls)
        assert any("INSERT INTO certificates" in sql for sql in executed_sqls)
        assert any("INSERT INTO experiences" in sql for sql in executed_sqls)
        assert any("INSERT INTO candidate_skills" in sql for sql in executed_sqls)

    @pytest.mark.asyncio
    async def test_auto_fill_skips_when_already_populated(self) -> None:
        cid = uuid4()
        mock_db = AsyncMock()

        # Mock SELECT queries to return > 0 existing records (user already has data)
        mock_db.scalar = AsyncMock(return_value=2)
        mock_db.execute = AsyncMock(return_value=MagicMock(fetchone=MagicMock(return_value=("Lead", "Hanoi", "Existing summary"))))

        edus = [EducationEntry(institution="HUST", degree="Engineer")]
        certs = [CertificationEntry(name="AWS SAA")]
        exps = [WorkExperience(company="Acme", title="Dev")]

        await _auto_fill_profile_if_empty(
            db=mock_db,
            candidate_id=cid,
            summary="New summary",
            headline="New headline",
            location="New location",
            skills=["Python"],
            educations=edus,
            certifications=certs,
            experiences=exps,
        )

        executed_sqls = [call.args[0].text if hasattr(call.args[0], "text") else str(call.args[0]) for call in mock_db.execute.call_args_list]

        # No INSERT statements should have run
        assert not any("INSERT INTO educations" in sql for sql in executed_sqls)
        assert not any("INSERT INTO certificates" in sql for sql in executed_sqls)
        assert not any("INSERT INTO experiences" in sql for sql in executed_sqls)
        assert not any("INSERT INTO candidate_skills" in sql for sql in executed_sqls)

