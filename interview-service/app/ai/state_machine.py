"""Canonical interview stages and compatibility helpers.

The live orchestrator uses ``cumulative_assessment.CumulativeAssessmentPolicy``
for evidence-driven decisions. This module remains the shared state vocabulary
for the text engine and old persisted sessions; it has no question-count policy.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from pydantic import BaseModel

if TYPE_CHECKING:
    from app.ai.interview_engine import AnswerEvaluation, InterviewSessionContext


class InterviewStage:
    """The six permitted stages, in their only valid forward order."""

    INTRODUCTION = "INTRODUCTION"
    CV_VERIFICATION = "CV_VERIFICATION"
    TECHNICAL_SKILL_ASSESSMENT = "TECHNICAL_SKILL_ASSESSMENT"
    PROBLEM_SOLVING = "PROBLEM_SOLVING"
    CLOSING = "CLOSING"
    COMPLETED = "COMPLETED"

    # Read aliases preserve callers and old records but never create runtime stages.
    TECHNICAL_DEEP_DIVE = TECHNICAL_SKILL_ASSESSMENT
    SKILL_GAP_PROBING = TECHNICAL_SKILL_ASSESSMENT
    BEHAVIORAL = PROBLEM_SOLVING
    ROLE_ALIGNMENT = TECHNICAL_SKILL_ASSESSMENT
    STAGE_1_VERIFY_CV = "VERIFY_CV_PROJECTS"
    STAGE_2_DEEP_DIVE = TECHNICAL_SKILL_ASSESSMENT
    STAGE_3_SKILL_GAP = TECHNICAL_SKILL_ASSESSMENT
    STAGE_4_SUMMARY = "SUMMARY"


def is_cv_verification_stage(stage: str | None) -> bool:
    return stage in (InterviewStage.CV_VERIFICATION, InterviewStage.STAGE_1_VERIFY_CV)


def is_summary_stage(stage: str | None) -> bool:
    return stage in (InterviewStage.CLOSING, InterviewStage.COMPLETED, InterviewStage.STAGE_4_SUMMARY)


class StateTransition(BaseModel):
    current_state: str
    next_state: str
    reason: str
    should_advance_question: bool = True
    is_complete: bool = False


class StateTransitionEngine:
    """Compatibility helper; the cumulative policy is the runtime authority."""

    @staticmethod
    def compute_next_state(
        session_ctx: InterviewSessionContext,
        last_evaluation: AnswerEvaluation | None = None,
    ) -> StateTransition:
        current = session_ctx.current_state or InterviewStage.INTRODUCTION
        score = last_evaluation.score if last_evaluation else None

        if current == InterviewStage.INTRODUCTION:
            return StateTransition(
                current_state=current,
                next_state=InterviewStage.CV_VERIFICATION if session_ctx.has_cv else InterviewStage.TECHNICAL_SKILL_ASSESSMENT,
                reason="Introduction completed; moving to the next applicable assessment stage.",
            )
        if is_cv_verification_stage(current):
            if score is not None and score < 0.55 and session_ctx.followups_in_state < 2:
                return StateTransition(current_state=current, next_state=current, reason="CV evidence remains incomplete; clarification is allowed.", should_advance_question=False)
            return StateTransition(current_state=current, next_state=InterviewStage.TECHNICAL_SKILL_ASSESSMENT, reason="CV objective is supported or reasonable clarification is exhausted.")
        if current == InterviewStage.TECHNICAL_SKILL_ASSESSMENT:
            if score is not None and score < 0.55 and session_ctx.followups_in_state < 2:
                return StateTransition(current_state=current, next_state=current, reason="Technical competency needs a targeted follow-up.", should_advance_question=False)
            return StateTransition(current_state=current, next_state=InterviewStage.PROBLEM_SOLVING, reason="Technical objectives are sufficiently assessed or clarification is exhausted.")
        if current == InterviewStage.PROBLEM_SOLVING:
            if score is not None and score < 0.55 and session_ctx.followups_in_state < 3:
                return StateTransition(current_state=current, next_state=current, reason="Problem-solving reasoning needs a targeted follow-up.", should_advance_question=False)
            return StateTransition(current_state=current, next_state=InterviewStage.CLOSING, reason="Problem-solving assessment is complete or reasonably exhausted.")
        if current == InterviewStage.CLOSING:
            return StateTransition(current_state=current, next_state=InterviewStage.COMPLETED, reason="Closing completed.", should_advance_question=False, is_complete=True)
        return StateTransition(current_state=current, next_state=InterviewStage.COMPLETED, reason="Interview completed.", should_advance_question=False, is_complete=True)


def compute_stage_for_question(
    question_number: int,
    max_questions: int | None = None,
    skill_gaps: list[str] | None = None,
    has_cv: bool = True,
) -> str:
    """Deprecated compatibility mapping for callers without persisted evidence.

    The live flow never calls this function; its progression is validated from the
    competency ledger. It exposes only canonical stages.
    """
    if question_number <= 1:
        return InterviewStage.CV_VERIFICATION if has_cv else InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    if max_questions is not None and max_questions > 0 and question_number >= max_questions:
        return InterviewStage.CLOSING
    return InterviewStage.TECHNICAL_SKILL_ASSESSMENT
