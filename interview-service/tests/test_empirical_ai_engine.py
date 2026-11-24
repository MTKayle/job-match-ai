import asyncio
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import UUID, uuid4
import pytest
from pydantic import BaseModel

from app.core.config import settings
from app.integrations.providers import AIProvider
from app.integrations.gemini import GeminiAIProvider
from app.ai.interview_engine import (
    InterviewEngine,
    InterviewQuestion,
    AnswerEvaluation,
    InterviewSessionContext,
    InterviewSummary,
    InterviewStage,
    QuestionType,
    RecommendationLevel,
    QaExchange,
    make_interview_engine,
)


# ---------------------------------------------------------------------------
# Test Providers for Simulation
# ---------------------------------------------------------------------------

class TimeoutProvider(AIProvider):
    """Provider that simulates asyncio.TimeoutError or slow execution."""

    def __init__(self, delay: float = 0.0):
        self.delay = delay

    async def generate(self, prompt: str, *, metadata=None) -> str:
        if self.delay > 0:
            await asyncio.sleep(self.delay)
        raise TimeoutError("Simulated LLM call timeout")

    async def generate_structured(self, prompt: str, schema: type, *, metadata=None) -> object:
        if self.delay > 0:
            await asyncio.sleep(self.delay)
        raise asyncio.TimeoutError("Simulated asyncio timeout")

    async def generate_embedding(self, text: str, *, task_type=None) -> list[float]:
        raise TimeoutError("Simulated embedding timeout")


class CrashingProvider(AIProvider):
    """Provider that throws arbitrary network or runtime exceptions."""

    def __init__(self, exception_type: type[Exception] = RuntimeError, message: str = "LLM service crashed"):
        self.exc = exception_type(message)

    async def generate(self, prompt: str, *, metadata=None) -> str:
        raise self.exc

    async def generate_structured(self, prompt: str, schema: type, *, metadata=None) -> object:
        raise self.exc

    async def generate_embedding(self, text: str, *, task_type=None) -> list[float]:
        raise self.exc


class EmptyResponseProvider(AIProvider):
    """Provider returning structured schema with empty fields."""

    async def generate(self, prompt: str, *, metadata=None) -> str:
        return ""

    async def generate_structured(self, prompt: str, schema: type, *, metadata=None) -> object:
        return schema.model_construct()

    async def generate_embedding(self, text: str, *, task_type=None) -> list[float]:
        return []


# ---------------------------------------------------------------------------
# 1. Factory make_interview_engine Challenges
# ---------------------------------------------------------------------------

class TestFactoryEmpirical:
    """Empirical challenge of make_interview_engine factory."""

    def test_factory_without_api_key(self):
        """Factory when gemini_api_key is empty/None should initialize in fallback mode."""
        with patch.object(settings, "gemini_api_key", ""):
            engine = make_interview_engine()
            assert isinstance(engine, InterviewEngine)
            assert isinstance(engine.provider, GeminiAIProvider)
            assert engine.provider.api_key == ""
            assert engine.provider.client is None

    def test_factory_with_api_key(self):
        """Factory when gemini_api_key is provided should instantiate GenAI Client."""
        with patch("app.integrations.gemini.genai.Client") as mock_client_cls:
            mock_client_cls.return_value = MagicMock()
            with patch.object(settings, "gemini_api_key", "test-key-factory-123"):
                engine = make_interview_engine()
                assert isinstance(engine, InterviewEngine)
                assert isinstance(engine.provider, GeminiAIProvider)
                assert engine.provider.api_key == "test-key-factory-123"
                assert engine.provider.client is not None
                mock_client_cls.assert_called_once_with(api_key="test-key-factory-123")

    def test_factory_with_explicit_custom_provider(self):
        """Factory with explicit provider overrides default GeminiAIProvider."""
        custom_provider = TimeoutProvider()
        engine = make_interview_engine(provider=custom_provider)
        assert isinstance(engine, InterviewEngine)
        assert engine.provider is custom_provider

    def test_factory_with_whitespace_key(self):
        """Factory with whitespace-only key should treat it as empty."""
        with patch.object(settings, "gemini_api_key", "   "):
            engine = make_interview_engine()
            assert engine.provider.api_key == ""
            assert engine.provider.client is None


# ---------------------------------------------------------------------------
# 2. GeminiAIProvider Fallback & Resilience Challenges
# ---------------------------------------------------------------------------

class TestGeminiAIProviderEmpirical:
    """Empirical challenges for GeminiAIProvider contracts and retry mechanics."""

    @pytest.mark.asyncio
    async def test_missing_api_key_mock_generate(self):
        """When api_key is empty, generate() returns deterministic mock string."""
        provider = GeminiAIProvider(api_key="")
        res = await provider.generate("Tell me about Java Spring Boot architecture")
        assert res.startswith("[Mock Gemini] Response for: Tell me about Java Spring Boot")

    @pytest.mark.asyncio
    async def test_missing_api_key_mock_generate_structured(self):
        """When api_key is empty, generate_structured() returns default Pydantic model."""
        provider = GeminiAIProvider(api_key="")
        res = await provider.generate_structured("Prompt", InterviewQuestion)
        assert isinstance(res, InterviewQuestion)
        assert res.content == ""

    @pytest.mark.asyncio
    async def test_missing_api_key_mock_generate_embedding(self):
        """When api_key is empty, generate_embedding() returns 768-dim zero vector."""
        provider = GeminiAIProvider(api_key="")
        vec = await provider.generate_embedding("Text for embedding")
        assert isinstance(vec, list)
        assert len(vec) == 768
        assert all(v == 0.0 for v in vec)

    @pytest.mark.asyncio
    async def test_invalid_api_key_non_transient_failure_raises(self):
        """When client throws a 400 or 403 API key error, it does not retry and raises immediately."""
        with patch("app.integrations.gemini.genai.Client") as mock_client_cls:
            mock_aio = MagicMock()
            mock_aio.models.generate_content = AsyncMock(
                side_effect=Exception("400 API_KEY_INVALID: The provided API key is invalid.")
            )
            mock_client = MagicMock()
            mock_client.aio = mock_aio
            mock_client_cls.return_value = mock_client

            provider = GeminiAIProvider(api_key="invalid-api-key")

            with pytest.raises(Exception, match="400 API_KEY_INVALID"):
                await provider.generate("Test prompt")

            # Non-transient should fail on the very first attempt without retrying
            assert mock_aio.models.generate_content.call_count == 1

    @pytest.mark.asyncio
    async def test_transient_error_exponential_backoff_exhaustion(self):
        """When client experiences 429 ResourceExhausted, retries 3 times then raises."""
        with patch("app.integrations.gemini.genai.Client") as mock_client_cls:
            mock_aio = MagicMock()
            mock_aio.models.generate_content = AsyncMock(
                side_effect=Exception("429 ResourceExhausted: high demand")
            )
            mock_client = MagicMock()
            mock_client.aio = mock_aio
            mock_client_cls.return_value = mock_client

            provider = GeminiAIProvider(api_key="fake-key")

            with patch("asyncio.sleep", new_callable=AsyncMock) as mock_sleep:
                with pytest.raises(Exception, match="ResourceExhausted"):
                    await provider.generate("Test prompt")

                assert mock_aio.models.generate_content.call_count == 3
                assert mock_sleep.call_count == 2
                mock_sleep.assert_any_call(1.0)
                mock_sleep.assert_any_call(2.0)

    @pytest.mark.asyncio
    async def test_transient_error_recovery_on_second_attempt(self):
        """When client encounters transient 503 on first try but recovers on second."""
        with patch("app.integrations.gemini.genai.Client") as mock_client_cls:
            mock_aio = MagicMock()
            success_response = MagicMock()
            success_response.text = "Recovered response successfully."
            mock_aio.models.generate_content = AsyncMock(
                side_effect=[Exception("503 UNAVAILABLE: service overloaded"), success_response]
            )
            mock_client = MagicMock()
            mock_client.aio = mock_aio
            mock_client_cls.return_value = mock_client

            provider = GeminiAIProvider(api_key="fake-key")

            with patch("asyncio.sleep", new_callable=AsyncMock) as mock_sleep:
                res = await provider.generate("Test prompt")
                assert res == "Recovered response successfully."
                assert mock_aio.models.generate_content.call_count == 2
                assert mock_sleep.call_count == 1
                mock_sleep.assert_called_once_with(1.0)


# ---------------------------------------------------------------------------
# 3. InterviewEngine Resilience Under Timeout & Exceptions
# ---------------------------------------------------------------------------

class TestInterviewEngineResilience:
    """Empirical challenges verifying InterviewEngine resilience under timeout and exceptions."""

    @pytest.fixture
    def sample_cv(self):
        return {
            "fullName": "Jane Doe",
            "skills": ["Python", "FastAPI", "Docker", "PostgreSQL"],
            "experienceYears": 4.5,
            "projects": [
                {
                    "name": "Job Platform Engine",
                    "role": "Lead Backend Engineer",
                    "technologies": ["Python", "PostgreSQL", "Redis"],
                    "description": "Architected low-latency microservices with high concurrent throughput.",
                }
            ],
        }

    @pytest.fixture
    def sample_jd(self):
        return {
            "title": "Senior Backend Developer",
            "requiredSkills": ["Python", "FastAPI", "PostgreSQL", "Kubernetes", "AWS"],
            "responsibilities": ["Design scalable REST and WebSocket APIs", "Optimize SQL queries"],
        }

    @pytest.fixture
    def sample_session_ctx(self):
        return InterviewSessionContext(
            session_id=uuid4(),
            candidate_id=uuid4(),
            job_id=uuid4(),
            current_question_number=2,
            max_questions=5,
            skill_gap=["Kubernetes", "AWS"],
            history=[
                QaExchange(
                    question="Tell me about your Job Platform Engine project.",
                    answer="I designed the asynchronous backend using FastAPI and PostgreSQL with partitioned tables.",
                    score=0.85,
                    related_skill="PostgreSQL",
                )
            ],
        )

    # --- generate_opening_question resilience ---

    @pytest.mark.asyncio
    async def test_opening_question_with_timeout_exception(self, sample_cv, sample_jd):
        """Simulate timeout during generate_opening_question: should catch and return valid fallback."""
        engine = InterviewEngine(provider=TimeoutProvider())
        session_id = uuid4()

        result = await engine.generate_opening_question(
            cv_data=sample_cv,
            jd_data=sample_jd,
            skill_gap=["Kubernetes"],
            session_id=session_id,
        )

        assert isinstance(result, InterviewQuestion)
        assert result.sequence_number == 1
        assert result.stage == InterviewStage.STAGE_1_VERIFY_CV
        assert len(result.content) > 20
        assert "Job Platform Engine" in result.content or "Backend Engineer" in result.content

    @pytest.mark.asyncio
    async def test_opening_question_with_crashing_provider(self, sample_cv, sample_jd):
        """Simulate unexpected runtime crash during generate_opening_question."""
        engine = InterviewEngine(provider=CrashingProvider(ConnectionResetError, "Peer connection reset"))
        result = await engine.generate_opening_question(cv_data=sample_cv, jd_data=sample_jd)

        assert isinstance(result, InterviewQuestion)
        assert result.sequence_number == 1
        assert result.stage == InterviewStage.STAGE_1_VERIFY_CV
        assert len(result.content) > 0

    @pytest.mark.asyncio
    async def test_opening_question_with_empty_response(self, sample_cv, sample_jd):
        """Provider returns empty schema content: should detect and apply fallback."""
        engine = InterviewEngine(provider=EmptyResponseProvider())
        result = await engine.generate_opening_question(cv_data=sample_cv, jd_data=sample_jd)

        assert isinstance(result, InterviewQuestion)
        assert len(result.content) > 0
        assert result.sequence_number == 1

    # --- evaluate_answer resilience ---

    @pytest.mark.asyncio
    async def test_evaluate_answer_with_timeout_exception(self, sample_session_ctx):
        """Simulate timeout during evaluate_answer: should catch and compute heuristic fallback."""
        engine = InterviewEngine(provider=TimeoutProvider())
        q = InterviewQuestion(
            question_id=uuid4(),
            content="How do you handle database migration rollbacks in production?",
            related_skill="PostgreSQL",
        )
        answer = "We use Alembic scripts with explicit downgrade functions and test rollbacks in staging environments."

        result = await engine.evaluate_answer(question=q, answer=answer, session_context=sample_session_ctx)

        assert isinstance(result, AnswerEvaluation)
        assert result.question_id == q.question_id
        assert 0.0 <= result.score <= 1.0
        assert len(result.feedback) > 0
        assert len(result.strength_noted) > 0
        assert len(result.improvement_area) > 0
        assert result.is_complete is False

    @pytest.mark.asyncio
    async def test_evaluate_answer_with_crash_and_max_questions_reached(self):
        """Simulate crash during evaluate_answer on the final question: is_complete must be True."""
        engine = InterviewEngine(provider=CrashingProvider())
        session_ctx = InterviewSessionContext(
            current_question_number=5,
            max_questions=5,
        )
        q = InterviewQuestion(question_id=uuid4(), content="Final question?")
        answer = "A comprehensive final answer detailing all technical aspects and monitoring alerts."

        result = await engine.evaluate_answer(question=q, answer=answer, session_context=session_ctx)

        assert isinstance(result, AnswerEvaluation)
        assert result.is_complete is True
        assert result.score > 0.6  # Solid substantive answer gets good heuristic score

    # --- generate_next_question resilience ---

    @pytest.mark.asyncio
    async def test_generate_next_question_with_timeout_exception(self, sample_session_ctx, sample_cv, sample_jd):
        """Simulate timeout during generate_next_question: should catch and provide fallback."""
        engine = InterviewEngine(provider=TimeoutProvider())
        result = await engine.generate_next_question(
            session_context=sample_session_ctx,
            cv_data=sample_cv,
            jd_data=sample_jd,
        )

        assert isinstance(result, InterviewQuestion)
        assert result.sequence_number == sample_session_ctx.current_question_number
        assert result.stage == InterviewStage.STAGE_2_DEEP_DIVE
        assert len(result.content) > 10

    @pytest.mark.asyncio
    async def test_generate_next_question_stage_3_skill_gap_fallback(self, sample_cv, sample_jd):
        """Simulate crash during late question with skill gaps: should produce Stage 3 probing question."""
        engine = InterviewEngine(provider=CrashingProvider(TimeoutError, "Timeout waiting for model response"))
        late_session_ctx = InterviewSessionContext(
            current_question_number=4,
            max_questions=5,
            skill_gap=["Kubernetes", "AWS"],
            history=[
                QaExchange(question="Q1", answer="A1", score=0.8),
                QaExchange(question="Q2", answer="A2", score=0.8),
                QaExchange(question="Q3", answer="A3", score=0.7),
            ],
        )

        result = await engine.generate_next_question(
            session_context=late_session_ctx,
            cv_data=sample_cv,
            jd_data=sample_jd,
        )

        assert isinstance(result, InterviewQuestion)
        assert result.stage == InterviewStage.STAGE_3_SKILL_GAP
        assert result.sequence_number == 4
        assert "Kubernetes" in result.content or "AWS" in result.content
        assert result.related_skill in ["Kubernetes", "AWS"]

    # --- generate_summary resilience ---

    @pytest.mark.asyncio
    async def test_generate_summary_with_timeout_exception(self, sample_session_ctx, sample_cv, sample_jd):
        """Simulate timeout during generate_summary: must return deterministic fallback summary."""
        engine = InterviewEngine(provider=TimeoutProvider())
        target_sid = sample_session_ctx.session_id

        result = await engine.generate_summary(
            session_context=sample_session_ctx,
            cv_data=sample_cv,
            jd_data=sample_jd,
            session_id=target_sid,
        )

        assert isinstance(result, InterviewSummary)
        assert result.session_id == target_sid
        assert result.overall_score == 0.85  # Average of single 0.85 history item
        assert result.recommendation == RecommendationLevel.STRONGLY_RECOMMEND
        assert len(result.overall_assessment) > 20
        assert len(result.strengths) >= 1
        assert len(result.weaknesses) >= 1
        assert "Kubernetes" in result.skill_gaps

    @pytest.mark.asyncio
    async def test_generate_summary_with_crashing_provider(self, sample_cv, sample_jd):
        """Simulate provider crash with multiple exchanges producing calculated average."""
        engine = InterviewEngine(provider=CrashingProvider(RuntimeError, "Fatal Gemini 500 error"))
        sid = uuid4()
        history_session_ctx = InterviewSessionContext(
            session_id=sid,
            current_question_number=3,
            max_questions=3,
            history=[
                QaExchange(question="Q1", answer="A1", score=0.9, related_skill="FastAPI"),
                QaExchange(question="Q2", answer="A2", score=0.4, related_skill="Redis"),
                QaExchange(question="Q3", answer="A3", score=0.5, related_skill="Docker"),
            ],
        )

        result = await engine.generate_summary(
            session_context=history_session_ctx,
            cv_data=sample_cv,
            jd_data=sample_jd,
        )

        assert isinstance(result, InterviewSummary)
        assert result.session_id == sid
        # Avg score: (0.9 + 0.4 + 0.5) / 3 = 0.60
        assert result.overall_score == 0.60
        assert result.recommendation == RecommendationLevel.NEUTRAL
        assert any("FastAPI" in s for s in result.strengths)
        assert any("Redis" in w for w in result.weaknesses)

    @pytest.mark.asyncio
    async def test_generate_summary_empty_response_fallback(self, sample_session_ctx):
        """Provider returns empty overall_assessment: engine catches and falls back."""
        engine = InterviewEngine(provider=EmptyResponseProvider())
        result = await engine.generate_summary(session_context=sample_session_ctx)

        assert isinstance(result, InterviewSummary)
        assert len(result.overall_assessment) > 0
        assert result.overall_score == 0.85
