"""Cumulative, evidence-based assessment for the adaptive interview.

This module deliberately owns *assessment policy*, not audio or turn delivery.  The
model may propose a next action, but this module reconstructs the competency
state from the persisted session snapshot and validates that proposal before the
orchestrator can act on it.
"""

from __future__ import annotations

from copy import deepcopy
from typing import Any

from pydantic import BaseModel, Field

from app.ai.state_machine import InterviewStage, is_cv_verification_stage


class AssessmentAction:
    ASK_FOLLOW_UP = "ASK_FOLLOW_UP"
    ASK_NEW_QUESTION = "ASK_NEW_QUESTION"
    ADVANCE_STAGE = "ADVANCE_STAGE"
    COMPLETE_INTERVIEW = "COMPLETE_INTERVIEW"
    CLARIFY_QUESTION = "CLARIFY_QUESTION"
    UNABLE_TO_ANSWER = "UNABLE_TO_ANSWER"
    PROMPT_INJECTION = "PROMPT_INJECTION"


class CompetencyStatus:
    NOT_ASSESSED = "NOT_ASSESSED"
    INSUFFICIENT_EVIDENCE = "INSUFFICIENT_EVIDENCE"
    PARTIALLY_SUPPORTED = "PARTIALLY_SUPPORTED"
    SUPPORTED = "SUPPORTED"
    CONTRADICTORY = "CONTRADICTORY"


class AnswerAssessment(BaseModel):
    relevance: float = Field(default=0.0, ge=0.0, le=1.0)
    technical_correctness: float = Field(default=0.0, ge=0.0, le=1.0)
    depth: float = Field(default=0.0, ge=0.0, le=1.0)
    reasoning: float = Field(default=0.0, ge=0.0, le=1.0)
    practical_application: float = Field(default=0.0, ge=0.0, le=1.0)
    overall_assessment: str = ""
    assessment_confidence: float = Field(default=0.0, ge=0.0, le=1.0)


class EvidenceItem(BaseModel):
    competency: str = ""
    evidence: str = ""
    evidence_type: str = "KNOWLEDGE"
    confidence: float = Field(default=0.0, ge=0.0, le=1.0)
    strength: str = ""
    gap: str = ""
    source_turn_id: str | None = None


class CompetencyUpdate(BaseModel):
    competency: str = ""
    status: str = CompetencyStatus.INSUFFICIENT_EVIDENCE
    reason: str = ""
    missing_evidence: list[str] = Field(default_factory=list)
    criteria_addressed: list[str] = Field(default_factory=list)
    contradictions: list[str] = Field(default_factory=list)


class DecisionProposal(BaseModel):
    action: str = AssessmentAction.ASK_FOLLOW_UP
    reason: str = ""
    target_objective: str | None = None
    proposed_next_stage: str | None = None


class NextQuestion(BaseModel):
    text: str = ""
    purpose: str = ""
    expected_evidence: list[str] = Field(default_factory=list)


class CumulativeAssessment(BaseModel):
    answer_assessment: AnswerAssessment = Field(default_factory=AnswerAssessment)
    evidence: list[EvidenceItem] = Field(default_factory=list)
    competency_updates: list[CompetencyUpdate] = Field(default_factory=list)
    decision: DecisionProposal = Field(default_factory=DecisionProposal)
    next_question: NextQuestion = Field(default_factory=NextQuestion)


_VALID_ACTIONS = {
    AssessmentAction.ASK_FOLLOW_UP,
    AssessmentAction.ASK_NEW_QUESTION,
    AssessmentAction.ADVANCE_STAGE,
    AssessmentAction.COMPLETE_INTERVIEW,
}
_VALID_STATUSES = {
    CompetencyStatus.NOT_ASSESSED,
    CompetencyStatus.INSUFFICIENT_EVIDENCE,
    CompetencyStatus.PARTIALLY_SUPPORTED,
    CompetencyStatus.SUPPORTED,
    CompetencyStatus.CONTRADICTORY,
}


def build_competency_objectives(required_skills: list[str], has_cv: bool) -> list[dict[str, Any]]:
    """Create the compact, persisted objective plan from existing JD requirements."""
    objectives: list[dict[str, Any]] = []
    if has_cv:
        objectives.append(
            {
                "name": "CV verification",
                "stage": InterviewStage.CV_VERIFICATION,
                "priority": "HIGH",
                "criteria": ["personal contribution", "implementation detail", "outcome or trade-off"],
                "status": CompetencyStatus.NOT_ASSESSED,
                "evidence": [],
                "gaps": [],
                "contradictions": [],
                "followups": 0,
            }
        )
    seen_skills: set[str] = set()
    for skill in required_skills:
        name = str(skill).strip()
        if not name or name.casefold() in seen_skills:
            continue
        seen_skills.add(name.casefold())
        objectives.append(
            {
                "name": name,
                "stage": InterviewStage.TECHNICAL_SKILL_ASSESSMENT,
                "priority": "HIGH",
                "criteria": ["correct understanding", "practical application", "reasoning or trade-off"],
                "status": CompetencyStatus.NOT_ASSESSED,
                "evidence": [],
                "gaps": [],
                "contradictions": [],
                "followups": 0,
            }
        )
    objectives.append(
        {
            "name": "Problem solving",
            "stage": InterviewStage.PROBLEM_SOLVING,
            "priority": "HIGH",
            "criteria": ["problem decomposition", "technical decision", "trade-off or validation"],
            "status": CompetencyStatus.NOT_ASSESSED,
            "evidence": [],
            "gaps": [],
            "contradictions": [],
            "followups": 0,
        }
    )
    return objectives


def assessment_state(snapshot_data: dict[str, Any] | None, required_skills: list[str], has_cv: bool) -> dict[str, Any]:
    """Read persisted assessment data or derive it from the already-persisted JD."""
    snapshot = snapshot_data or {}
    saved = snapshot.get("adaptive_assessment")
    if isinstance(saved, dict) and isinstance(saved.get("objectives"), list):
        state = deepcopy(saved)
        state.setdefault("objectives", [])
        return state
    return {"objectives": build_competency_objectives(required_skills, has_cv)}


def _objective_for_stage(state: dict[str, Any], stage: str, target: str | None = None) -> dict[str, Any] | None:
    objectives = state.get("objectives", [])
    if target:
        for objective in objectives:
            if objective.get("name", "").casefold() == target.casefold():
                return objective
    stage_objectives = [o for o in objectives if o.get("stage") == stage]
    for objective in stage_objectives:
        if objective.get("status") != CompetencyStatus.SUPPORTED:
            return objective
    return stage_objectives[0] if stage_objectives else None


def _next_stage(current_stage: str, has_cv: bool) -> str:
    if current_stage == InterviewStage.INTRODUCTION:
        return InterviewStage.CV_VERIFICATION if has_cv else InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    if is_cv_verification_stage(current_stage):
        return InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    if current_stage == InterviewStage.TECHNICAL_SKILL_ASSESSMENT:
        return InterviewStage.PROBLEM_SOLVING
    if current_stage == InterviewStage.PROBLEM_SOLVING:
        return InterviewStage.CLOSING
    if current_stage == InterviewStage.CLOSING:
        return InterviewStage.COMPLETED
    return InterviewStage.COMPLETED


def _followup_limit(stage: str) -> int:
    if is_cv_verification_stage(stage) or stage == InterviewStage.TECHNICAL_SKILL_ASSESSMENT:
        return 2
    if stage == InterviewStage.PROBLEM_SOLVING:
        return 3
    return 0


def _another_unresolved_objective(
    state: dict[str, Any], stage: str, current_name: str | None
) -> dict[str, Any] | None:
    """Find a different objective for an actual new question in the same stage."""
    for objective in state.get("objectives", []):
        if objective.get("stage") != stage:
            continue
        if objective.get("name") == current_name:
            continue
        if objective.get("status") != CompetencyStatus.SUPPORTED:
            return objective
    return None


def _stage_exit_allowed(state: dict[str, Any], stage: str) -> bool:
    """Every required objective must be supported or reasonably exhausted."""
    limit = _followup_limit(stage)
    objectives = [o for o in state.get("objectives", []) if o.get("stage") == stage]
    return bool(objectives) and all(
        objective.get("status") == CompetencyStatus.SUPPORTED
        or int(objective.get("followups", 0)) >= limit
        for objective in objectives
    )


def build_cumulative_assessment_prompt(
    *,
    stage: str,
    target_objective: str | None,
    current_question: str,
    answer: str,
    source_turn_id: str | None,
    state: dict[str, Any],
    followups_in_stage: int,
    allowed_actions: list[str],
) -> str:
    """Make the model assess one answer *against* the accumulated objective state."""
    return f"""You are assessing a finalized answer in a professional technical interview.
Return only the requested structured result. Do not address the candidate.

CURRENT STAGE: {stage}
CURRENT COMPETENCY OBJECTIVE: {target_objective or 'not yet selected'}
CURRENT QUESTION: {current_question or '(question was delivered by voice)'}
CURRENT ANSWER (turn {source_turn_id or 'unknown'}):
{answer}

PERSISTED CUMULATIVE COMPETENCY STATE:
{state}

FOLLOW-UPS ALREADY ASKED FOR THE ACTIVE STAGE: {followups_in_stage}
BACKEND-ALLOWED PROPOSAL ACTIONS: {allowed_actions}

Assess cumulatively, never in isolation. Explicitly distinguish new evidence in this
answer from already-established evidence in the state, unresolved gaps, gaps now
addressed, and contradictions across answers. Evidence must be traceable to candidate
statements in this answer; use source_turn_id exactly as '{source_turn_id or ''}' and
do not invent it. A concise accurate answer may be strong; length is not evidence.

Only mark SUPPORTED when all assessment criteria for that objective have adequate
evidence across the interview. A single answer may support it only if that one answer
genuinely covers every criterion. Mark contradictions neutrally and ask for
clarification only when useful. Propose ASK_FOLLOW_UP, ASK_NEW_QUESTION,
ADVANCE_STAGE, or COMPLETE_INTERVIEW; the backend will validate the proposal.
"""


class CumulativeAssessmentPolicy:
    """Backend authority for objective updates and LLM action validation."""

    @staticmethod
    def apply(
        assessment: CumulativeAssessment,
        *,
        state: dict[str, Any],
        stage: str,
        has_cv: bool,
        source_turn_id: str | None,
        followups_in_stage: int,
    ) -> tuple[dict[str, Any], DecisionProposal]:
        updated = deepcopy(state)
        objectives = updated.setdefault("objectives", [])

        # Apply only updates for persisted objectives.  An LLM cannot create an
        # objective or write a state transition by inventing a competency name.
        for change in assessment.competency_updates:
            objective = _objective_for_stage(updated, stage, change.competency)
            if not objective or objective.get("name", "").casefold() != change.competency.casefold():
                continue
            status = change.status if change.status in _VALID_STATUSES else CompetencyStatus.INSUFFICIENT_EVIDENCE
            criteria = {str(item).casefold() for item in change.criteria_addressed}
            required = {str(item).casefold() for item in objective.get("criteria", [])}
            matching_evidence = [
                item for item in assessment.evidence
                if item.competency.casefold() == objective.get("name", "").casefold() and item.evidence.strip()
            ]
            # A status of SUPPORTED needs evidence and all criteria.  This permits
            # a genuinely comprehensive single answer without treating a keyword as proof.
            if status == CompetencyStatus.SUPPORTED and (not matching_evidence or not required.issubset(criteria)):
                status = CompetencyStatus.PARTIALLY_SUPPORTED
            objective["status"] = status
            objective["gaps"] = list(dict.fromkeys(change.missing_evidence))
            objective["contradictions"] = list(dict.fromkeys(change.contradictions))
            if change.contradictions:
                objective["status"] = CompetencyStatus.CONTRADICTORY

        for evidence in assessment.evidence:
            objective = _objective_for_stage(updated, stage, evidence.competency)
            if not objective or objective.get("name", "").casefold() != evidence.competency.casefold():
                continue
            if evidence.source_turn_id and source_turn_id and evidence.source_turn_id != source_turn_id:
                continue
            objective.setdefault("evidence", []).append(
                {
                    "text": evidence.evidence.strip(),
                    "type": evidence.evidence_type,
                    "confidence": evidence.confidence,
                    "strength": evidence.strength,
                    "gap": evidence.gap,
                    "source_turn_id": source_turn_id,
                }
            )

        proposed = assessment.decision
        objective = _objective_for_stage(updated, stage, proposed.target_objective)
        limit = _followup_limit(stage)
        action = proposed.action if proposed.action in _VALID_ACTIONS else AssessmentAction.ASK_FOLLOW_UP

        # Intro and closing are stage-controlled and never interpreted as technical evidence.
        if stage == InterviewStage.INTRODUCTION:
            action = AssessmentAction.ADVANCE_STAGE
        elif stage == InterviewStage.CLOSING:
            action = AssessmentAction.COMPLETE_INTERVIEW
        elif action == AssessmentAction.COMPLETE_INTERVIEW:
            action = AssessmentAction.ADVANCE_STAGE

        unresolved = bool(objective and objective.get("status") != CompetencyStatus.SUPPORTED)
        exhausted = bool(objective and int(objective.get("followups", 0)) >= limit)
        if action == AssessmentAction.ASK_FOLLOW_UP:
            if not unresolved or exhausted or limit == 0:
                action = AssessmentAction.ASK_NEW_QUESTION if _objective_for_stage(updated, stage) else AssessmentAction.ADVANCE_STAGE
            elif objective:
                objective["followups"] = int(objective.get("followups", 0)) + 1
        elif action == AssessmentAction.ADVANCE_STAGE:
            # Advancement needs sufficient evidence or exhausted reasonable clarification (intro always advances).
            if stage != InterviewStage.INTRODUCTION and unresolved and not exhausted:
                action = AssessmentAction.ASK_FOLLOW_UP
                objective["followups"] = int(objective.get("followups", 0)) + 1
            elif stage != InterviewStage.INTRODUCTION and not _stage_exit_allowed(updated, stage):
                action = AssessmentAction.ASK_NEW_QUESTION
                objective = _another_unresolved_objective(
                    updated, stage, objective.get("name") if objective else None
                ) or objective
        elif action == AssessmentAction.ASK_NEW_QUESTION:
            # "New" means another competency, rather than a third paraphrase of an
            # exhausted objective. A stage with no such objective can now exit.
            if unresolved and not exhausted:
                action = AssessmentAction.ASK_FOLLOW_UP
                objective["followups"] = int(objective.get("followups", 0)) + 1
            else:
                another = _another_unresolved_objective(
                    updated, stage, objective.get("name") if objective else None
                )
                if another:
                    objective = another
                elif _stage_exit_allowed(updated, stage):
                    action = AssessmentAction.ADVANCE_STAGE

        if action == AssessmentAction.ADVANCE_STAGE:
            next_stage = _next_stage(stage, has_cv)
            next_objective = _objective_for_stage(updated, next_stage)
        elif action == AssessmentAction.COMPLETE_INTERVIEW:
            next_stage = InterviewStage.COMPLETED
            next_objective = None
        else:
            next_stage = None
            next_objective = objective

        reason = proposed.reason or "Validated against persisted competency evidence and follow-up policy."
        return updated, DecisionProposal(
            action=action,
            reason=reason,
            target_objective=(next_objective or {}).get("name") if next_objective else (
                None if action in (AssessmentAction.ADVANCE_STAGE, AssessmentAction.COMPLETE_INTERVIEW)
                else proposed.target_objective
            ),
            proposed_next_stage=next_stage,
        )
