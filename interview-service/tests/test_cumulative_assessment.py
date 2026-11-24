"""Unit tests for backend validation of cumulative competency decisions."""

from app.ai.cumulative_assessment import (
    AssessmentAction,
    CompetencyStatus,
    CompetencyUpdate,
    CumulativeAssessment,
    CumulativeAssessmentPolicy,
    DecisionProposal,
    EvidenceItem,
    assessment_state,
)
from app.ai.state_machine import InterviewStage


def _supported_update(name: str) -> CompetencyUpdate:
    return CompetencyUpdate(
        competency=name,
        status=CompetencyStatus.SUPPORTED,
        criteria_addressed=["correct understanding", "practical application", "reasoning or trade-off"],
    )


def _supported_evidence(name: str, turn_id: str) -> EvidenceItem:
    return EvidenceItem(
        competency=name,
        evidence="Candidate explained the implementation, validation, and trade-off.",
        evidence_type="IMPLEMENTATION",
        confidence=0.9,
        source_turn_id=turn_id,
    )


def test_technical_stage_cannot_advance_until_all_objectives_are_assessed() -> None:
    state = assessment_state({}, ["Python", "PostgreSQL"], has_cv=False)
    first = CumulativeAssessment(
        evidence=[_supported_evidence("Python", "turn-1")],
        competency_updates=[_supported_update("Python")],
        decision=DecisionProposal(action=AssessmentAction.ADVANCE_STAGE, target_objective="Python"),
    )

    state, decision = CumulativeAssessmentPolicy.apply(
        first,
        state=state,
        stage=InterviewStage.TECHNICAL_SKILL_ASSESSMENT,
        has_cv=False,
        source_turn_id="turn-1",
        followups_in_stage=0,
    )

    assert decision.action == AssessmentAction.ASK_NEW_QUESTION
    assert decision.target_objective == "PostgreSQL"

    second = CumulativeAssessment(
        evidence=[_supported_evidence("PostgreSQL", "turn-2")],
        competency_updates=[_supported_update("PostgreSQL")],
        decision=DecisionProposal(action=AssessmentAction.ADVANCE_STAGE, target_objective="PostgreSQL"),
    )
    _, decision = CumulativeAssessmentPolicy.apply(
        second,
        state=state,
        stage=InterviewStage.TECHNICAL_SKILL_ASSESSMENT,
        has_cv=False,
        source_turn_id="turn-2",
        followups_in_stage=0,
    )

    assert decision.action == AssessmentAction.ADVANCE_STAGE
    assert decision.proposed_next_stage == InterviewStage.PROBLEM_SOLVING


def test_supported_requires_all_criteria_and_traceable_evidence() -> None:
    state = assessment_state({}, ["Python"], has_cv=False)
    incomplete = CumulativeAssessment(
        competency_updates=[
            CompetencyUpdate(
                competency="Python",
                status=CompetencyStatus.SUPPORTED,
                criteria_addressed=["correct understanding"],
            )
        ],
        decision=DecisionProposal(action=AssessmentAction.ADVANCE_STAGE, target_objective="Python"),
    )

    state, decision = CumulativeAssessmentPolicy.apply(
        incomplete,
        state=state,
        stage=InterviewStage.TECHNICAL_SKILL_ASSESSMENT,
        has_cv=False,
        source_turn_id="turn-1",
        followups_in_stage=0,
    )

    assert state["objectives"][0]["status"] == CompetencyStatus.PARTIALLY_SUPPORTED
    assert decision.action == AssessmentAction.ASK_FOLLOW_UP
