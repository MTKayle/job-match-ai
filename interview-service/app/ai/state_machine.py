"""Dynamic State Machine & Progression Engine for AI Mock Interview.

Manages 9 canonical interview states:
  1. INTRODUCTION
  2. CV_VERIFICATION (or VERIFY_CV_PROJECTS)
  3. ROLE_ALIGNMENT
  4. TECHNICAL_DEEP_DIVE
  5. SKILL_GAP_PROBING
  6. PROBLEM_SOLVING
  7. BEHAVIORAL
  8. CLOSING
  9. COMPLETED (or SUMMARY)

Provides both the modern dynamic StateTransitionEngine and the backward-compatible
compute_stage_for_question helper for legacy turn counters.
"""

from __future__ import annotations

from typing import TYPE_CHECKING
from pydantic import BaseModel, Field

if TYPE_CHECKING:
    from app.ai.interview_engine import AnswerEvaluation, InterviewSessionContext


class InterviewStage:
    """Canonical interview stages and backward-compatible aliases."""

    # 9 Canonical Stages
    INTRODUCTION = "INTRODUCTION"
    CV_VERIFICATION = "CV_VERIFICATION"
    ROLE_ALIGNMENT = "ROLE_ALIGNMENT"
    TECHNICAL_DEEP_DIVE = "TECHNICAL_DEEP_DIVE"
    SKILL_GAP_PROBING = "SKILL_GAP_PROBING"
    PROBLEM_SOLVING = "PROBLEM_SOLVING"
    BEHAVIORAL = "BEHAVIORAL"
    CLOSING = "CLOSING"
    COMPLETED = "COMPLETED"

    # Backward compatibility aliases (matches existing DB records & tests)
    STAGE_1_VERIFY_CV = "VERIFY_CV_PROJECTS"
    STAGE_2_DEEP_DIVE = "TECHNICAL_DEEP_DIVE"
    STAGE_3_SKILL_GAP = "SKILL_GAP_PROBING"
    STAGE_4_SUMMARY = "SUMMARY"


def is_cv_verification_stage(stage: str | None) -> bool:
    """Check if stage represents CV verification."""
    if not stage:
        return False
    return stage in (
        InterviewStage.CV_VERIFICATION,
        InterviewStage.STAGE_1_VERIFY_CV,
        "CV_VERIFICATION",
        "VERIFY_CV_PROJECTS",
    )


def is_summary_stage(stage: str | None) -> bool:
    """Check if stage represents completion/summary."""
    if not stage:
        return False
    return stage in (
        InterviewStage.CLOSING,
        InterviewStage.COMPLETED,
        InterviewStage.STAGE_4_SUMMARY,
        "CLOSING",
        "COMPLETED",
        "SUMMARY",
    )


class StateTransition(BaseModel):
    """Result of computing next state transition."""

    current_state: str
    next_state: str
    reason: str
    should_advance_question: bool = True
    is_complete: bool = False


class StateTransitionEngine:
    """Determines dynamic runtime state transitions based on session progress and evaluations."""

    @staticmethod
    def compute_next_state(
        session_ctx: InterviewSessionContext,
        last_evaluation: AnswerEvaluation | None = None,
    ) -> StateTransition:
        """Compute the next state transition dynamically.

        Rules:
        - If budget exhausted -> CLOSING or COMPLETED.
        - has_cv == False -> Skips CV_VERIFICATION directly into TECHNICAL_DEEP_DIVE.
        - Follow-up probe: if CV_VERIFICATION answer is vague (score < 0.55) and followups < 1,
          remains in state for 1 follow-up without advancing question index.
        - Senior/Lead candidates escalate to PROBLEM_SOLVING during deep dive.
        - Skill gaps are probed when present.
        - Final turns transition through BEHAVIORAL and CLOSING.
        """
        curr = session_ctx.current_state or InterviewStage.INTRODUCTION

        # Check budget limits
        if session_ctx.current_question_number >= session_ctx.max_questions:
            if curr in (InterviewStage.CLOSING, InterviewStage.COMPLETED, InterviewStage.STAGE_4_SUMMARY):
                return StateTransition(
                    current_state=curr,
                    next_state=InterviewStage.COMPLETED,
                    reason="Interview session completed all stages",
                    should_advance_question=False,
                    is_complete=True,
                )
            return StateTransition(
                current_state=curr,
                next_state=InterviewStage.CLOSING,
                reason="Maximum question budget reached; transitioning to closing",
                should_advance_question=True,
                is_complete=False,
            )

        # 1. INTRODUCTION
        if curr == InterviewStage.INTRODUCTION:
            if session_ctx.has_cv:
                return StateTransition(
                    current_state=curr,
                    next_state=InterviewStage.CV_VERIFICATION,
                    reason="Session initiated; verifying claimed projects in CV",
                )
            return StateTransition(
                current_state=curr,
                next_state=InterviewStage.TECHNICAL_DEEP_DIVE,
                reason="Practicing without CV; skipping CV verification to begin technical deep dive",
            )

        # 2. CV_VERIFICATION
        if is_cv_verification_stage(curr):
            if (
                last_evaluation
                and last_evaluation.score < 0.55
                and session_ctx.followups_in_state < 1
            ):
                return StateTransition(
                    current_state=curr,
                    next_state=curr,
                    reason="Candidate answer lacked specificity; asking 1 follow-up probe on personal implementation",
                    should_advance_question=False,
                )
            return StateTransition(
                current_state=curr,
                next_state=InterviewStage.TECHNICAL_DEEP_DIVE,
                reason="CV verification completed; transitioning to core technical deep dive",
            )

        # 3. ROLE_ALIGNMENT
        if curr == InterviewStage.ROLE_ALIGNMENT:
            return StateTransition(
                current_state=curr,
                next_state=InterviewStage.TECHNICAL_DEEP_DIVE,
                reason="Role alignment completed; advancing to technical deep dive",
            )

        # 4. TECHNICAL_DEEP_DIVE
        if curr in (InterviewStage.TECHNICAL_DEEP_DIVE, InterviewStage.STAGE_2_DEEP_DIVE):
            turns = session_ctx.turns_in_state
            level = (session_ctx.level or "MID_LEVEL").upper()
            is_senior = any(k in level for k in ("SENIOR", "LEAD", "ARCHITECT", "PRINCIPAL"))

            # Condition: Senior candidate escalation to Problem Solving
            if (
                is_senior
                and "PROBLEM_SOLVING" not in session_ctx.objectives_completed
                and turns >= 2
            ):
                return StateTransition(
                    current_state=curr,
                    next_state=InterviewStage.PROBLEM_SOLVING,
                    reason="Senior level candidate; escalating to real-time architectural problem solving",
                )

            # Condition: Skill gaps probing
            if (
                session_ctx.skill_gap
                and "SKILL_GAP_PROBING" not in session_ctx.objectives_completed
                and turns >= 2
            ):
                return StateTransition(
                    current_state=curr,
                    next_state=InterviewStage.SKILL_GAP_PROBING,
                    reason="Core technical deep dive established; probing identified skill gaps",
                )

            # Condition: Behavioral near end
            remaining = session_ctx.max_questions - session_ctx.current_question_number
            if remaining <= 1 and "BEHAVIORAL" not in session_ctx.objectives_completed:
                return StateTransition(
                    current_state=curr,
                    next_state=InterviewStage.BEHAVIORAL,
                    reason="Approaching final questions; evaluating behavioral ownership and collaboration",
                )

            return StateTransition(
                current_state=curr,
                next_state=InterviewStage.TECHNICAL_DEEP_DIVE,
                reason="Continuing technical deep dive on core role competencies",
            )

        # 5. PROBLEM_SOLVING
        if curr == InterviewStage.PROBLEM_SOLVING:
            if (
                session_ctx.skill_gap
                and "SKILL_GAP_PROBING" not in session_ctx.objectives_completed
            ):
                return StateTransition(
                    current_state=curr,
                    next_state=InterviewStage.SKILL_GAP_PROBING,
                    reason="Problem solving evaluated; probing identified skill gaps",
                )
            remaining = session_ctx.max_questions - session_ctx.current_question_number
            if remaining <= 1:
                return StateTransition(
                    current_state=curr,
                    next_state=InterviewStage.BEHAVIORAL,
                    reason="Advancing to behavioral stage",
                )
            return StateTransition(
                current_state=curr,
                next_state=InterviewStage.TECHNICAL_DEEP_DIVE,
                reason="Returning to technical deep dive",
            )

        # 6. SKILL_GAP_PROBING
        if curr in (InterviewStage.SKILL_GAP_PROBING, InterviewStage.STAGE_3_SKILL_GAP):
            remaining = session_ctx.max_questions - session_ctx.current_question_number
            if (
                remaining <= 1
                or session_ctx.turns_in_state >= len(session_ctx.skill_gap)
                or session_ctx.turns_in_state >= 2
            ):
                return StateTransition(
                    current_state=curr,
                    next_state=InterviewStage.BEHAVIORAL,
                    reason="Skill gaps evaluated; transitioning to behavioral competencies",
                )
            return StateTransition(
                current_state=curr,
                next_state=InterviewStage.SKILL_GAP_PROBING,
                reason="Probing next unverified skill requirement",
            )

        # 7. BEHAVIORAL
        if curr == InterviewStage.BEHAVIORAL:
            return StateTransition(
                current_state=curr,
                next_state=InterviewStage.CLOSING,
                reason="Behavioral evaluation completed; entering interview closing",
            )

        # 8. CLOSING
        if curr == InterviewStage.CLOSING:
            return StateTransition(
                current_state=curr,
                next_state=InterviewStage.COMPLETED,
                reason="Interview closing finished; generating final evaluation",
                should_advance_question=False,
                is_complete=True,
            )

        # Fallback default
        return StateTransition(
            current_state=curr,
            next_state=InterviewStage.COMPLETED,
            reason="Session reached final completed state",
            should_advance_question=False,
            is_complete=True,
        )


def compute_stage_for_question(
    question_number: int,
    max_questions: int,
    skill_gaps: list[str],
    has_cv: bool = True,
) -> str:
    """Determine the legacy interview stage based on sequence number and gaps.

    Maintains 100% backward compatibility for turn-based test suites:
      - With CV:
        - Question 1: Stage 1 (Verify CV & Projects).
        - Mid questions: Stage 2 (Technical Deep Dive).
        - Later questions (if skill gaps exist): Stage 3 (Skill Gap Probing).
      - Without CV (Pure JD practice):
        - Skips Stage 1 (Verify CV & Projects).
        - Question 1 onwards: Stage 2 (Technical Deep Dive) and Stage 3 (Skill Gap Probing).
    """
    if not has_cv:
        cutoff_for_gaps = max(1, max_questions - len(skill_gaps))
        if question_number >= cutoff_for_gaps and skill_gaps:
            return InterviewStage.STAGE_3_SKILL_GAP
        return InterviewStage.STAGE_2_DEEP_DIVE

    if question_number <= 1:
        return InterviewStage.STAGE_1_VERIFY_CV

    if max_questions <= 3:
        if question_number == 2:
            return InterviewStage.STAGE_2_DEEP_DIVE
        return (
            InterviewStage.STAGE_3_SKILL_GAP
            if skill_gaps
            else InterviewStage.STAGE_2_DEEP_DIVE
        )

    cutoff_for_gaps = max(2, max_questions - len(skill_gaps))
    if question_number >= cutoff_for_gaps and skill_gaps:
        return InterviewStage.STAGE_3_SKILL_GAP

    return InterviewStage.STAGE_2_DEEP_DIVE
