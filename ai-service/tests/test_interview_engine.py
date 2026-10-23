"""Unit tests for InterviewEngine (P3-7).

Tests cover:
  - Schema instantiation & JSON alias normalization (Java DTO compatibility)
  - CV & JD normalization helpers (Pydantic, Java camelCase, and plain dicts)
  - Session context parsing and history tracking
  - Dynamic stage progression (Stage 1 Verify CV -> Stage 2 Deep Dive -> Stage 3 Skill Gap)
  - Prompt builders
  - Deterministic fallbacks (no network / LLM failure resilience)
  - Engine methods (generate_opening_question, evaluate_answer, generate_next_question, generate_summary)
  - Factory function
"""

from __future__ import annotations

import uuid
from unittest.mock import AsyncMock

import pytest
from app.ai.interview_engine import (
    AnswerEvaluation,
    InterviewEngine,
    InterviewQuestion,
    InterviewSessionContext,
    InterviewStage,
    InterviewSummary,
    QaExchange,
    QuestionType,
    RecommendationLevel,
    build_evaluation_prompt,
    build_next_question_prompt,
    build_opening_question_prompt,
    build_summary_prompt,
    compute_stage_for_question,
    fallback_evaluation,
    fallback_next_question,
    fallback_opening_question,
    fallback_summary,
    make_interview_engine,
    normalize_cv_context,
    normalize_jd_context,
    normalize_session_context,
)
from app.integrations.providers import AIProvider

# ---------------------------------------------------------------------------
# Fixtures & Helpers
# ---------------------------------------------------------------------------


class DummyProvider(AIProvider):
    """Stub AIProvider for testing."""

    def __init__(self, structured_return=None, should_fail: bool = False) -> None:
        self.structured_return = structured_return
        self.should_fail = should_fail
        self.last_prompt = ""

    async def generate(self, prompt: str, *, metadata=None) -> str:
        if self.should_fail:
            raise RuntimeError("LLM network timeout")
        return "Dummy generated text"

    async def generate_structured(self, prompt: str, schema, *, metadata=None):
        self.last_prompt = prompt
        if self.should_fail:
            raise RuntimeError("LLM structured generation failed")
        if self.structured_return is not None:
            return self.structured_return
        # Default empty model validation
        return schema.model_validate({})

    async def generate_embedding(self, text: str, *, task_type=None) -> list[float]:
        return [0.1] * 768


@pytest.fixture
def sample_cv_dict():
    return {
        "candidateName": "Alice Smith",
        "summary": "Full stack engineer with 4 years experience.",
        "skills": ["Java", "Spring Boot", "PostgreSQL", "Docker"],
        "experiences": [
            {
                "title": "Backend Engineer",
                "company": "CloudTech",
                "durationMonths": 24,
                "description": "Built high-throughput payment microservices.",
                "technologies": ["Java", "Spring Boot", "Kafka"],
            }
        ],
        "projects": [
            {
                "name": "OrderService",
                "description": "Distributed checkout pipeline processing 10k RPS.",
                "technologies": ["Java", "Spring Boot", "Redis"],
                "role": "Lead Architect",
            }
        ],
    }


@pytest.fixture
def sample_jd_dict():
    return {
        "jobTitle": "Senior Java Backend Engineer",
        "companyName": "FinTech Corp",
        "description": "Looking for senior backend dev to design event-driven services.",
        "requiredSkills": ["Java", "Spring Boot", "Kafka", "PostgreSQL"],
        "preferredSkills": ["Kubernetes", "AWS"],
        "jobLevel": "SENIOR",
        "jobType": "FULL_TIME",
        "minimumYearsExperience": 3,
    }


# ---------------------------------------------------------------------------
# Tests: Normalization and Context Parsing
# ---------------------------------------------------------------------------


class TestNormalization:
    def test_normalize_cv_context_with_camelcase_dict(self, sample_cv_dict):
        ctx = normalize_cv_context(sample_cv_dict)
        assert ctx["candidate_name"] == "Alice Smith"
        assert "Spring Boot" in ctx["skills"]
        assert len(ctx["experiences"]) == 1
        assert ctx["experiences"][0]["title"] == "Backend Engineer"
        assert len(ctx["projects"]) == 1
        assert ctx["projects"][0]["name"] == "OrderService"

    def test_normalize_cv_context_none_or_empty(self):
        ctx = normalize_cv_context(None)
        assert ctx["candidate_name"] == ""
        assert ctx["skills"] == []
        assert ctx["experiences"] == []
        assert ctx["projects"] == []

    def test_normalize_jd_context_with_camelcase_dict(self, sample_jd_dict):
        ctx = normalize_jd_context(sample_jd_dict)
        assert ctx["job_title"] == "Senior Java Backend Engineer"
        assert ctx["company_name"] == "FinTech Corp"
        assert "Kafka" in ctx["required_skills"]
        assert "AWS" in ctx["preferred_skills"]
        assert ctx["min_experience_years"] == 3

    def test_normalize_jd_context_none_or_empty(self):
        ctx = normalize_jd_context(None)
        assert ctx["job_title"] == ""
        assert ctx["required_skills"] == []

    def test_normalize_session_context_from_dict(self):
        sid = uuid.uuid4()
        cid = uuid.uuid4()
        jid = uuid.uuid4()
        data = {
            "sessionId": str(sid),
            "candidateId": str(cid),
            "jobId": str(jid),
            "currentQuestionNumber": 3,
            "maxQuestions": 5,
            "skillGap": ["Kafka", "Kubernetes"],
            "history": [
                {
                    "question": "Q1 text",
                    "answer": "A1 text",
                    "score": 0.85,
                    "questionType": "TECHNICAL",
                    "relatedSkill": "Java",
                }
            ],
        }
        ctx = normalize_session_context(data)
        assert ctx.session_id == sid
        assert ctx.candidate_id == cid
        assert ctx.job_id == jid
        assert ctx.current_question_number == 3
        assert ctx.max_questions == 5
        assert ctx.skill_gap == ["Kafka", "Kubernetes"]
        assert len(ctx.history) == 1
        assert ctx.history[0].score == 0.85
        assert ctx.history[0].related_skill == "Java"

    def test_normalize_session_context_already_instance(self):
        ctx = InterviewSessionContext(current_question_number=2, max_questions=4)
        result = normalize_session_context(ctx)
        assert result is ctx


# ---------------------------------------------------------------------------
# Tests: Stage Progression Logic
# ---------------------------------------------------------------------------


class TestStageProgression:
    def test_stage_1_for_first_question(self):
        stage = compute_stage_for_question(1, max_questions=5, skill_gaps=["Kafka"])
        assert stage == InterviewStage.STAGE_1_VERIFY_CV

    def test_stage_2_deep_dive_in_early_middle(self):
        stage = compute_stage_for_question(2, max_questions=5, skill_gaps=["Kafka"])
        assert stage == InterviewStage.STAGE_2_DEEP_DIVE

    def test_stage_3_skill_gap_when_approaching_end(self):
        stage = compute_stage_for_question(4, max_questions=5, skill_gaps=["Kafka", "AWS"])
        assert stage == InterviewStage.STAGE_3_SKILL_GAP

    def test_no_stage_3_if_no_skill_gaps(self):
        stage = compute_stage_for_question(4, max_questions=5, skill_gaps=[])
        assert stage == InterviewStage.STAGE_2_DEEP_DIVE

    def test_short_interview_transitions(self):
        assert compute_stage_for_question(1, 3, ["Kafka"]) == InterviewStage.STAGE_1_VERIFY_CV
        assert compute_stage_for_question(2, 3, ["Kafka"]) == InterviewStage.STAGE_2_DEEP_DIVE
        assert compute_stage_for_question(3, 3, ["Kafka"]) == InterviewStage.STAGE_3_SKILL_GAP


# ---------------------------------------------------------------------------
# Tests: Prompt Builders
# ---------------------------------------------------------------------------


class TestPromptBuilders:
    def test_opening_prompt_includes_projects_and_title(self, sample_cv_dict, sample_jd_dict):
        cv_ctx = normalize_cv_context(sample_cv_dict)
        jd_ctx = normalize_jd_context(sample_jd_dict)
        prompt = build_opening_question_prompt(cv_ctx, jd_ctx)
        assert "Alice Smith" in prompt
        assert "OrderService" in prompt
        assert "Senior Java Backend Engineer" in prompt
        assert "STAGE 1" in prompt.upper()

    def test_next_question_prompt_includes_history(self, sample_jd_dict):
        jd_ctx = normalize_jd_context(sample_jd_dict)
        session_ctx = InterviewSessionContext(
            current_question_number=2,
            max_questions=5,
            skill_gap=["Kafka"],
            history=[
                QaExchange(
                    question="Describe OrderService",
                    answer="Built it using Spring Boot and Redis",
                    score=0.9,
                    related_skill="Redis",
                )
            ],
        )
        prompt = build_next_question_prompt(
            session_ctx,
            InterviewStage.STAGE_2_DEEP_DIVE,
            cv_ctx={},
            jd_ctx=jd_ctx,
        )
        assert "Exchange #1" in prompt
        assert "Built it using Spring Boot" in prompt
        assert "STAGE 2: TECHNICAL DEEP DIVE" in prompt

    def test_next_question_prompt_skill_gap_stage(self):
        session_ctx = InterviewSessionContext(
            current_question_number=4,
            max_questions=5,
            skill_gap=["Kafka"],
            history=[],
        )
        prompt = build_next_question_prompt(
            session_ctx,
            InterviewStage.STAGE_3_SKILL_GAP,
        )
        assert "STAGE 3: SKILL GAP PROBING" in prompt
        assert "Kafka" in prompt

    def test_evaluation_prompt_contains_criteria(self):
        q = InterviewQuestion(
            content="How do you handle Redis cache stampede?",
            type=QuestionType.TECHNICAL,
            related_skill="Redis",
        )
        prompt = build_evaluation_prompt(q, "I use probabilistic early expiration with mutex locks.")
        assert "Redis cache stampede" in prompt
        assert "mutex locks" in prompt
        assert "0.85 - 1.00" in prompt

    def test_summary_prompt_contains_metrics(self):
        session_ctx = InterviewSessionContext(
            history=[
                QaExchange(question="Q1", answer="A1", score=0.8),
                QaExchange(question="Q2", answer="A2", score=0.9),
            ],
            skill_gap=["Kafka"],
        )
        prompt = build_summary_prompt(session_ctx)
        assert "Average answer score: 0.85" in prompt
        assert "Kafka" in prompt


# ---------------------------------------------------------------------------
# Tests: Fallback Generation
# ---------------------------------------------------------------------------


class TestFallbacks:
    def test_fallback_opening_question_with_project(self, sample_cv_dict, sample_jd_dict):
        cv_ctx = normalize_cv_context(sample_cv_dict)
        jd_ctx = normalize_jd_context(sample_jd_dict)
        q = fallback_opening_question(cv_ctx, jd_ctx)
        assert "OrderService" in q.content
        assert q.sequence_number == 1
        assert q.stage == InterviewStage.STAGE_1_VERIFY_CV

    def test_fallback_opening_question_with_experiences_only(self):
        cv_ctx = {
            "projects": [],
            "experiences": [{"title": "DevOps Engineer", "company": "ScaleUp"}],
            "skills": ["Terraform"],
        }
        jd_ctx = {"job_title": "Platform Engineer", "required_skills": ["Terraform"]}
        q = fallback_opening_question(cv_ctx, jd_ctx)
        assert "DevOps Engineer at ScaleUp" in q.content
        assert q.sequence_number == 1

    def test_fallback_opening_question_empty_cv_uses_jd_skill(self):
        cv_ctx = {"projects": [], "experiences": [], "skills": []}
        jd_ctx = {"required_skills": ["PostgreSQL"]}
        q = fallback_opening_question(cv_ctx, jd_ctx)
        assert "PostgreSQL" in q.content

    def test_fallback_next_question_deep_dive(self, sample_jd_dict):
        jd_ctx = normalize_jd_context(sample_jd_dict)
        session_ctx = InterviewSessionContext(current_question_number=2)
        q = fallback_next_question(
            session_ctx,
            InterviewStage.STAGE_2_DEEP_DIVE,
            jd_ctx=jd_ctx,
        )
        assert q.sequence_number == 2
        assert q.stage == InterviewStage.STAGE_2_DEEP_DIVE
        assert q.related_skill in jd_ctx["required_skills"]

    def test_fallback_next_question_skill_gap(self):
        session_ctx = InterviewSessionContext(
            current_question_number=4,
            skill_gap=["Distributed Tracing"],
        )
        q = fallback_next_question(session_ctx, InterviewStage.STAGE_3_SKILL_GAP)
        assert "Distributed Tracing" in q.content
        assert q.related_skill == "Distributed Tracing"

    def test_fallback_evaluation_heuristic_scores(self):
        q = InterviewQuestion(content="Sample question?")

        # Empty answer
        ev_empty = fallback_evaluation(q, "")
        assert ev_empty.score == 0.0

        # Short answer
        ev_short = fallback_evaluation(q, "Yes, I did that.")
        assert ev_short.score == 0.35

        # Substantive answer
        detailed = "We decoupled our services using an event-driven architecture with Apache Kafka. Every order status change produced an immutable event to a compacted topic with partitioned keys."
        ev_detailed = fallback_evaluation(q, detailed)
        assert ev_detailed.score == 0.78
        assert ev_detailed.is_complete is False

    def test_fallback_evaluation_sets_complete_on_max_questions(self):
        q = InterviewQuestion()
        session_ctx = InterviewSessionContext(current_question_number=5, max_questions=5)
        ev = fallback_evaluation(q, "Detailed answer for the final question in session.", session_ctx)
        assert ev.is_complete is True

    def test_fallback_summary_calculation(self):
        sid = uuid.uuid4()
        session_ctx = InterviewSessionContext(
            session_id=sid,
            skill_gap=["Kafka"],
            history=[
                QaExchange(question="Q1", answer="A1", score=0.9, related_skill="Java"),
                QaExchange(question="Q2", answer="A2", score=0.85, related_skill="Spring"),
            ],
        )
        summary = fallback_summary(session_ctx)
        assert summary.session_id == sid
        assert summary.overall_score >= 0.85
        assert summary.recommendation == RecommendationLevel.STRONGLY_RECOMMEND
        assert any("Java" in s for s in summary.strengths)

    def test_fallback_summary_low_score_not_recommended(self):
        session_ctx = InterviewSessionContext(
            history=[
                QaExchange(question="Q1", answer="A1", score=0.3, related_skill="Kafka"),
                QaExchange(question="Q2", answer="A2", score=0.4, related_skill="Docker"),
            ]
        )
        summary = fallback_summary(session_ctx)
        assert summary.overall_score < 0.50
        assert summary.recommendation == RecommendationLevel.NOT_RECOMMEND


# ---------------------------------------------------------------------------
# Tests: InterviewEngine Methods (Happy Path & Resilient Fallbacks)
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
class TestInterviewEngine:
    async def test_generate_opening_question_happy_path(self, sample_cv_dict, sample_jd_dict):
        expected_q = InterviewQuestion(
            content="Can you explain the Redis caching strategy in OrderService?",
            type=QuestionType.TECHNICAL,
            stage=InterviewStage.STAGE_1_VERIFY_CV,
            related_skill="Redis",
            sequence_number=1,
        )
        provider = DummyProvider(structured_return=expected_q)
        engine = InterviewEngine(provider)

        result = await engine.generate_opening_question(sample_cv_dict, sample_jd_dict)
        assert result.content == expected_q.content
        assert result.sequence_number == 1
        assert result.stage == InterviewStage.STAGE_1_VERIFY_CV
        assert "OrderService" in provider.last_prompt

    async def test_generate_opening_question_llm_failure_falls_back(
        self, sample_cv_dict, sample_jd_dict
    ):
        provider = DummyProvider(should_fail=True)
        engine = InterviewEngine(provider)

        result = await engine.generate_opening_question(sample_cv_dict, sample_jd_dict)
        assert "OrderService" in result.content
        assert result.sequence_number == 1
        assert result.stage == InterviewStage.STAGE_1_VERIFY_CV

    async def test_evaluate_answer_happy_path(self):
        qid = uuid.uuid4()
        q = InterviewQuestion(question_id=qid, content="What is an index in Postgres?")
        expected_eval = AnswerEvaluation(
            question_id=qid,
            score=0.92,
            feedback="Excellent explanation of B-Tree indexing.",
            strength_noted="Understands query execution plans.",
            improvement_area="",
            is_complete=False,
        )
        provider = DummyProvider(structured_return=expected_eval)
        engine = InterviewEngine(provider)

        ans = "A B-Tree index speeds up lookups from O(N) to O(log N) by maintaining a balanced search tree."
        result = await engine.evaluate_answer(q, ans)
        assert result.question_id == qid
        assert result.score == 0.92
        assert "B-Tree" in result.feedback

    async def test_evaluate_answer_llm_failure_falls_back(self):
        qid = uuid.uuid4()
        q = InterviewQuestion(question_id=qid, content="What is an index in Postgres?")
        provider = DummyProvider(should_fail=True)
        engine = InterviewEngine(provider)

        ans = "A B-Tree index accelerates search by storing sorted keys."
        result = await engine.evaluate_answer(q, ans)
        assert result.question_id == qid
        assert result.score > 0.5
        assert result.feedback != ""

    async def test_generate_next_question_happy_path_deep_dive(self, sample_jd_dict):
        expected_q = InterviewQuestion(
            content="How would you design a distributed lock in Java?",
            type=QuestionType.TECHNICAL,
            stage=InterviewStage.STAGE_2_DEEP_DIVE,
            related_skill="Java",
            sequence_number=2,
        )
        provider = DummyProvider(structured_return=expected_q)
        engine = InterviewEngine(provider)

        session_ctx = InterviewSessionContext(
            current_question_number=2,
            max_questions=5,
            skill_gap=["Kafka"],
        )
        result = await engine.generate_next_question(session_ctx, jd_data=sample_jd_dict)
        assert result.content == expected_q.content
        assert result.sequence_number == 2
        assert result.stage == InterviewStage.STAGE_2_DEEP_DIVE

    async def test_generate_next_question_llm_failure_falls_back(self, sample_jd_dict):
        provider = DummyProvider(should_fail=True)
        engine = InterviewEngine(provider)

        session_ctx = InterviewSessionContext(
            current_question_number=4,
            max_questions=5,
            skill_gap=["Kafka"],
        )
        result = await engine.generate_next_question(session_ctx, jd_data=sample_jd_dict)
        assert result.sequence_number == 4
        assert result.stage == InterviewStage.STAGE_3_SKILL_GAP
        assert "Kafka" in result.content

    async def test_generate_summary_happy_path(self):
        sid = uuid.uuid4()
        expected_summary = InterviewSummary(
            session_id=sid,
            overall_score=0.88,
            overall_assessment="Superb technical depth and verified architecture experience.",
            strengths=["Distributed Systems", "Database Tuning"],
            weaknesses=["Could be more familiar with Kubernetes"],
            skill_gaps=[],
            recommendation=RecommendationLevel.STRONGLY_RECOMMEND,
            recruiter_note="Hire immediately.",
        )
        provider = DummyProvider(structured_return=expected_summary)
        engine = InterviewEngine(provider)

        session_ctx = InterviewSessionContext(session_id=sid)
        result = await engine.generate_summary(session_ctx, session_id=sid)
        assert result.session_id == sid
        assert result.overall_score == 0.88
        assert result.recommendation == RecommendationLevel.STRONGLY_RECOMMEND

    async def test_generate_summary_llm_failure_falls_back(self):
        sid = uuid.uuid4()
        provider = DummyProvider(should_fail=True)
        engine = InterviewEngine(provider)

        session_ctx = InterviewSessionContext(
            session_id=sid,
            history=[
                QaExchange(question="Q1", answer="A1", score=0.75, related_skill="Java"),
                QaExchange(question="Q2", answer="A2", score=0.75, related_skill="Spring"),
            ],
        )
        result = await engine.generate_summary(session_ctx, session_id=sid)
        assert result.session_id == sid
        assert result.overall_score == 0.75
        assert result.recommendation == RecommendationLevel.RECOMMEND


# ---------------------------------------------------------------------------
# Tests: Factory
# ---------------------------------------------------------------------------


class TestFactory:
    def test_make_interview_engine(self):
        engine = make_interview_engine()
        assert isinstance(engine, InterviewEngine)
        assert engine.provider is not None
