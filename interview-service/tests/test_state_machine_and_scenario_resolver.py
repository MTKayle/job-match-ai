"""Tests for Dynamic State Machine, Scenario Resolver, and 5-Layer Prompt Composer."""

from __future__ import annotations

import uuid
from uuid import UUID
import pytest

from app.ai.interview_engine import (
    AnswerEvaluation,
    InterviewEngine,
    InterviewQuestion,
    InterviewSessionContext,
    InterviewStage,
    QaExchange,
    QuestionType,
)
from app.ai.scenario_resolver import ScenarioResolver
from app.ai.state_machine import (
    StateTransitionEngine,
    is_cv_verification_stage,
    is_summary_stage,
)
from app.ai.prompt_composer import (
    build_layer1_system_prompt,
    build_layer2_session_context,
    build_layer3_strategy_prompt,
    build_layer4_state_prompt,
    build_layer5_runtime_context,
    build_live_system_instruction,
    compose_prompt,
)


# ---------------------------------------------------------------------------
# 1. Scenario Resolver Tests
# ---------------------------------------------------------------------------


class TestScenarioResolver:
    """Verify level-adaptive framing and CV-claim depth escalation without topic censorship."""

    def test_intern_with_advanced_topic_on_cv_does_not_censor(self):
        """If an Intern explicitly claims Microservices/Kafka on CV, resolver unlocks hands-on verification."""
        framing = ScenarioResolver.resolve(
            level="INTERN",
            topic="Apache Kafka",
            has_cv_evidence=True,
        )
        assert framing.level == "INTERN"
        assert framing.depth == "practical_verification"
        assert framing.follow_up_allowed is True
        # Must instruct not to avoid/censor the advanced topic
        assert "Do NOT avoid or censor" in framing.framing_instruction
        assert "personally configured" in framing.framing_instruction
        assert "Kafka" in framing.framing_instruction

    def test_intern_without_cv_focuses_on_fundamentals(self):
        """For pure JD without CV evidence, Intern framing focuses on core concepts & fundamentals."""
        framing = ScenarioResolver.resolve(
            level="INTERN",
            topic="Binary Search Trees",
            has_cv_evidence=False,
        )
        assert framing.level == "INTERN"
        assert framing.depth == "concept_and_foundations"
        assert "core mechanisms" in framing.framing_instruction.lower()

    def test_junior_framing_focuses_on_practical_implementation(self):
        """Junior framing tests clean code, REST, transactions, and unit testing."""
        framing = ScenarioResolver.resolve(
            level="JUNIOR",
            topic="PostgreSQL Indexing",
            has_cv_evidence=False,
        )
        assert framing.level == "JUNIOR"
        assert framing.depth == "practical_fundamentals"
        assert "transactions" in framing.framing_instruction or "indexing" in framing.framing_instruction

    def test_mid_level_framing_focuses_on_architecture_and_caching(self):
        """Mid-level framing targets production architecture, caching strategies, and message queues."""
        framing = ScenarioResolver.resolve(
            level="MID_LEVEL",
            topic="Redis Caching",
            has_cv_evidence=False,
        )
        assert framing.level == "MID_LEVEL"
        assert framing.depth == "production_architecture"
        assert "caching strategies" in framing.framing_instruction

    def test_senior_framing_targets_distributed_systems_and_cap(self):
        """Senior level challenges candidate with high scale (100k+ RPS) and CAP/Saga trade-offs."""
        framing = ScenarioResolver.resolve(
            level="SENIOR",
            topic="Event-Driven Microservices",
            has_cv_evidence=False,
        )
        assert framing.level == "SENIOR"
        assert framing.depth == "distributed_scale_and_consistency"
        assert "CAP theorem" in framing.framing_instruction or "100k+ RPS" in framing.framing_instruction

    def test_architect_framing_targets_adrs_and_governance(self):
        """Architect / Lead level explores ADRs, disaster recovery, and organizational trade-offs."""
        framing = ScenarioResolver.resolve(
            level="SOLUTION_ARCHITECT",
            topic="Multi-Region Active-Active",
            has_cv_evidence=True,
        )
        assert framing.level == "ARCHITECT"
        assert framing.follow_up_allowed is True
        assert "high availability" in framing.framing_instruction.lower() or "sla" in framing.framing_instruction.lower()

    def test_resolve_level_with_zero_experience(self):
        """0 years maps to INTERN if title has intern, else FRESHER."""
        assert ScenarioResolver.resolve_level(exp_min=0, exp_max=0, title="Intern Backend Developer") == "INTERN"
        assert ScenarioResolver.resolve_level(exp_min=0, exp_max=0, title="Backend Developer") == "FRESHER"

    def test_resolve_level_with_range_and_title_keywords(self):
        """When experience is a range (e.g. 1-3), title keywords determine seniority calibration."""
        assert ScenarioResolver.resolve_level(exp_min=1, exp_max=3, title="Junior Java Developer") == "JUNIOR"
        assert ScenarioResolver.resolve_level(exp_min=1, exp_max=3, title="Middle Java Developer") == "MID_LEVEL"
        assert ScenarioResolver.resolve_level(exp_min=1, exp_max=3, title="Java Developer") == "MID_LEVEL"
        assert ScenarioResolver.resolve_level(exp_min=4, exp_max=6, title="Senior Software Engineer") == "SENIOR"
        assert ScenarioResolver.resolve_level(exp_min=5, exp_max=7, title="Tech Lead Engineer") == "LEAD"


# ---------------------------------------------------------------------------
# 2. Dynamic State Transition Engine Tests
# ---------------------------------------------------------------------------


class TestStateTransitionEngine:
    """Verify runtime state machine transitions across all 9 canonical stages."""

    def test_intro_with_cv_advances_to_cv_verification(self):
        """Initial state with attached CV enters CV_VERIFICATION."""
        ctx = InterviewSessionContext(
            current_state=InterviewStage.INTRODUCTION,
            has_cv=True,
            current_question_number=1,
            max_questions=5,
        )
        transition = StateTransitionEngine.compute_next_state(ctx)
        assert transition.next_state == InterviewStage.CV_VERIFICATION
        assert is_cv_verification_stage(transition.next_state)

    def test_intro_without_cv_skips_cv_verification(self):
        """Pure JD practice without CV skips CV_VERIFICATION straight to TECHNICAL_DEEP_DIVE."""
        ctx = InterviewSessionContext(
            current_state=InterviewStage.INTRODUCTION,
            has_cv=False,
            current_question_number=1,
            max_questions=5,
        )
        transition = StateTransitionEngine.compute_next_state(ctx)
        assert transition.next_state == InterviewStage.TECHNICAL_SKILL_ASSESSMENT
        assert "moving to the next applicable assessment stage" in transition.reason.lower()

    def test_cv_verification_vague_answer_triggers_followup_without_advancing(self):
        """Vague answer (score < 0.55) triggers 1 focused follow-up without consuming question count."""
        ctx = InterviewSessionContext(
            current_state=InterviewStage.CV_VERIFICATION,
            has_cv=True,
            turns_in_state=1,
            followups_in_state=0,
            current_question_number=1,
            max_questions=5,
        )
        eval_result = AnswerEvaluation(score=0.35, feedback="Answer was too vague")
        transition = StateTransitionEngine.compute_next_state(ctx, eval_result)

        assert transition.next_state == InterviewStage.CV_VERIFICATION
        assert transition.should_advance_question is False
        assert "clarification is allowed" in transition.reason.lower()

    def test_cv_verification_solid_answer_advances_to_deep_dive(self):
        """Solid answer (score >= 0.6) successfully advances to TECHNICAL_DEEP_DIVE."""
        ctx = InterviewSessionContext(
            current_state=InterviewStage.CV_VERIFICATION,
            has_cv=True,
            turns_in_state=1,
            followups_in_state=0,
            current_question_number=1,
            max_questions=5,
        )
        eval_result = AnswerEvaluation(score=0.85, feedback="Solid architecture explanation")
        transition = StateTransitionEngine.compute_next_state(ctx, eval_result)

        assert transition.next_state == InterviewStage.TECHNICAL_DEEP_DIVE
        assert transition.should_advance_question is True

    def test_senior_deep_dive_escalates_to_problem_solving(self):
        """Candidate with deep dive assessed escalates to PROBLEM_SOLVING."""
        ctx = InterviewSessionContext(
            current_state=InterviewStage.TECHNICAL_DEEP_DIVE,
            level="SENIOR",
            turns_in_state=2,
            current_question_number=3,
            max_questions=6,
            objectives_completed=[],
        )
        transition = StateTransitionEngine.compute_next_state(ctx)
        assert transition.next_state == InterviewStage.PROBLEM_SOLVING
        assert "Technical objectives are sufficiently assessed" in transition.reason

    def test_skill_gap_probing_triggered_when_gaps_exist(self):
        """Transition from TECHNICAL_DEEP_DIVE moves forward to PROBLEM_SOLVING."""
        ctx = InterviewSessionContext(
            current_state=InterviewStage.TECHNICAL_DEEP_DIVE,
            level="MID_LEVEL",
            turns_in_state=2,
            skill_gap=["Kafka", "Redis"],
            current_question_number=3,
            max_questions=6,
            objectives_completed=[],
        )
        transition = StateTransitionEngine.compute_next_state(ctx)
        assert transition.next_state == InterviewStage.PROBLEM_SOLVING

    def test_approaching_budget_transitions_to_behavioral_and_closing(self):
        """When near max_questions limit, transition moves through BEHAVIORAL then CLOSING then COMPLETED."""
        # 1. Near end -> BEHAVIORAL
        ctx = InterviewSessionContext(
            current_state=InterviewStage.TECHNICAL_DEEP_DIVE,
            current_question_number=4,
            max_questions=5,
            level="MID_LEVEL",
        )
        t1 = StateTransitionEngine.compute_next_state(ctx)
        assert t1.next_state == InterviewStage.BEHAVIORAL

        # 2. From BEHAVIORAL -> CLOSING
        ctx.current_state = InterviewStage.BEHAVIORAL
        t2 = StateTransitionEngine.compute_next_state(ctx)
        assert t2.next_state == InterviewStage.CLOSING

        # 3. From CLOSING -> COMPLETED
        ctx.current_state = InterviewStage.CLOSING
        ctx.current_question_number = 5
        t3 = StateTransitionEngine.compute_next_state(ctx)
        assert t3.next_state == InterviewStage.COMPLETED
        assert t3.is_complete is True
        assert is_summary_stage(t3.next_state)


# ---------------------------------------------------------------------------
# 3. 5-Layer Modular Prompt Composer Tests
# ---------------------------------------------------------------------------


class TestPromptComposer:
    """Verify 5-layer prompt composition and Gemini Live System Instruction building."""

    def test_compose_prompt_assembles_all_layers(self):
        """Check all 5 layers are composed seamlessly into structured LLM prompt."""
        l1 = build_layer1_system_prompt()
        l2 = build_layer2_session_context(
            jd_ctx={"job_title": "Backend Lead", "company_name": "FinTech Corp", "required_skills": ["Go", "Kafka"]},
            cv_ctx={"candidate_name": "Alex Nguyen", "skills": ["Go", "Docker"]},
            level="LEAD",
            has_cv=True,
        )
        l3 = build_layer3_strategy_prompt(level="LEAD", skill_gaps=["Kafka"], max_questions=5, has_cv=True)
        l4 = build_layer4_state_prompt(state=InterviewStage.TECHNICAL_DEEP_DIVE, target_skill="Kafka")
        l5 = build_layer5_runtime_context(history=[], current_question_number=1)

        prompt = compose_prompt(l1, l2, l3, l4, l5, sequence_number=1)

        assert "CORE PRINCIPLES" in prompt
        assert "FinTech Corp" in prompt
        assert "Backend Lead" in prompt
        assert "Alex Nguyen" in prompt
        assert "INTERVIEW STRATEGY" in prompt
        assert "TECHNICAL DEEP DIVE" in prompt
        assert "'sequence_number': 1" in prompt

    def test_build_live_system_instruction_with_and_without_cv(self):
        """Check Gemini Live System Instruction generates tailored spoken persona."""
        # Case A: With CV
        live_with_cv = build_live_system_instruction(
            snapshot_data={
                "job": {"title": "Fullstack Engineer", "level": "MID_LEVEL"},
                "candidate": {"name": "Linh Tran"},
            },
            has_cv=True,
            language="vi",
        )
        assert "Fullstack Engineer" in live_with_cv
        assert "Linh Tran" in live_with_cv
        assert "SPOKEN CONVERSATION RULES" in live_with_cv
        assert "Vietnamese" in live_with_cv

        # Case B: Without CV
        live_without_cv = build_live_system_instruction(
            snapshot_data={
                "job": {"title": "DevOps Architect", "level": "ARCHITECT"},
            },
            has_cv=False,
            language="en",
        )
        assert "DevOps Architect" in live_without_cv
        assert "without an attached CV" in live_without_cv
        assert "English" in live_without_cv


# ---------------------------------------------------------------------------
# 4. End-to-End Context Normalization Tests
# ---------------------------------------------------------------------------


class TestContextNormalization:
    """Ensure InterviewSessionContext preserves all state machine fields."""

    def test_context_roundtrip_with_new_fields(self):
        ctx_dict = {
            "sessionId": str(uuid.uuid4()),
            "candidateId": str(uuid.uuid4()),
            "jobId": str(uuid.uuid4()),
            "currentState": InterviewStage.PROBLEM_SOLVING,
            "turnsInState": 2,
            "followupsInState": 1,
            "level": "SENIOR",
            "hasCv": False,
            "objectivesCompleted": ["CV_VERIFICATION", "TECHNICAL_DEEP_DIVE"],
            "maxQuestions": 7,
            "currentQuestionNumber": 4,
            "skillGap": ["Elasticsearch"],
        }
        ctx = InterviewSessionContext.model_validate(ctx_dict)
        assert ctx.current_state == InterviewStage.PROBLEM_SOLVING
        assert ctx.turns_in_state == 2
        assert ctx.followups_in_state == 1
        assert ctx.level == "SENIOR"
        assert ctx.has_cv is False
        assert "TECHNICAL_DEEP_DIVE" in ctx.objectives_completed
        assert ctx.max_questions == 7
