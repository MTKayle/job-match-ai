"""Internal routes for AI Interview Engine (called by Java Core via AiServiceClient)."""

from __future__ import annotations

import logging
from typing import Any
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from app.ai.interview_engine import (
    AnswerEvaluation,
    InterviewQuestion,
    InterviewSessionContext,
    InterviewSummary,
    make_interview_engine,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/interview", tags=["internal-interview"])

# Singleton engine instance
engine = make_interview_engine()


class OpeningQuestionPayload(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    cv_data: Any | None = Field(default=None, alias="cvData")
    jd_data: Any | None = Field(default=None, alias="jdData")
    skill_gap: list[str] | None = Field(default=None, alias="skillGap")
    session_id: str | None = Field(default=None, alias="sessionId")


class EvaluateAnswerPayload(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    question: Any
    answer: str
    session_context: Any | None = Field(default=None, alias="sessionContext")


class SessionSummaryPayload(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    session_id: str | None = Field(default=None, alias="sessionId")
    session_context: Any | None = Field(default=None, alias="sessionContext")
    cv_data: Any | None = Field(default=None, alias="cvData")
    jd_data: Any | None = Field(default=None, alias="jdData")


@router.post("/opening-question", response_model=InterviewQuestion)
async def generate_opening_question(payload: OpeningQuestionPayload) -> InterviewQuestion:
    """Generate opening interview question verifying candidate's projects and CV claims."""
    try:
        return await engine.generate_opening_question(
            cv_data=payload.cv_data,
            jd_data=payload.jd_data,
            skill_gap=payload.skill_gap,
            session_id=payload.session_id,
        )
    except Exception as exc:
        logger.error("Failed to generate opening question: %s", exc, exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc))


@router.post("/evaluate-answer", response_model=AnswerEvaluation)
async def evaluate_answer(payload: EvaluateAnswerPayload) -> AnswerEvaluation:
    """Evaluate candidate's response to an interview question."""
    try:
        return await engine.evaluate_answer(
            question=payload.question,
            answer=payload.answer,
            session_context=payload.session_context,
        )
    except Exception as exc:
        logger.error("Failed to evaluate answer: %s", exc, exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc))


@router.post("/next-question", response_model=InterviewQuestion)
async def generate_next_question(context: InterviewSessionContext) -> InterviewQuestion:
    """Dynamically generate next question adapting to Stage 2 (Deep Dive) or Stage 3 (Skill Gap)."""
    try:
        return await engine.generate_next_question(session_context=context)
    except Exception as exc:
        logger.error("Failed to generate next question: %s", exc, exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc))


@router.post("/summary", response_model=InterviewSummary)
async def generate_summary(payload: SessionSummaryPayload) -> InterviewSummary:
    """Stage 4: Synthesise entire interview transcript into a final report."""
    try:
        ctx = payload.session_context or {
            "sessionId": payload.session_id,
            "currentQuestionNumber": 5,
            "maxQuestions": 5,
            "history": [],
        }
        return await engine.generate_summary(
            session_context=ctx,
            cv_data=payload.cv_data,
            jd_data=payload.jd_data,
            session_id=payload.session_id,
        )
    except Exception as exc:
        logger.error("Failed to generate summary: %s", exc, exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc))

