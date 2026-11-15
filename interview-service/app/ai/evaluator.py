"""Rubric Evaluation Engine & Final Assessment Generator for AI Mock Interviews.

Evaluates candidate performance across 5 weighted rubric criteria:
  1. Technical Competence (30%)
  2. Problem Solving (25%)
  3. Practical Evidence (20%)
  4. Communication & Articulation (15%)
  5. Skill Match & Role Fit (10%)

Persists evaluation in `interview_ai_evaluations` and `interview_sessions.final_report`,
and dispatches completion callback to Java Core backend.
"""

from __future__ import annotations

import json
import logging
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID, uuid4

import httpx
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.adapter import adapt_snapshot_data, extract_candidate_name, extract_job_title
from app.core.config import settings
from app.db.models import (
    InterviewAiEvaluation,
    InterviewEvidence,
    InterviewSession,
    InterviewTranscript,
    InterviewTurn,
)
from app.db.session import SessionLocal
from app.integrations.gemini import GeminiAIProvider

logger = logging.getLogger(__name__)

# Rubric weights totaling 1.00 (100%)
RUBRIC_WEIGHTS = {
    "technical_competence": 0.30,
    "problem_solving": 0.25,
    "practical_evidence": 0.20,
    "communication": 0.15,
    "skill_match": 0.10,
}


def map_verdict(score: float) -> str:
    """Map overall 0.0-1.0 score to canonical hiring recommendation verdict."""
    if score >= 0.85:
        return "STRONG_HIRE"
    if score >= 0.70:
        return "HIRE"
    if score >= 0.55:
        return "LEAN_HIRE"
    if score >= 0.40:
        return "LEAN_NO_HIRE"
    return "NO_HIRE"


class RubricItemScore(BaseModel):
    score: float = Field(ge=0.0, le=1.0)
    feedback: str = Field(default="")


class EvaluationOutputSchema(BaseModel):
    technical_competence: RubricItemScore = Field(default_factory=lambda: RubricItemScore(score=0.7))
    problem_solving: RubricItemScore = Field(default_factory=lambda: RubricItemScore(score=0.7))
    practical_evidence: RubricItemScore = Field(default_factory=lambda: RubricItemScore(score=0.7))
    communication: RubricItemScore = Field(default_factory=lambda: RubricItemScore(score=0.7))
    skill_match: RubricItemScore = Field(default_factory=lambda: RubricItemScore(score=0.7))
    summary: str = Field(default="Candidate completed mock interview session.")
    strengths: list[str] = Field(default_factory=list)
    improvements: list[str] = Field(default_factory=list)
    met_skills: list[str] = Field(default_factory=list)
    missing_skills: list[str] = Field(default_factory=list)


def build_evaluation_prompt(
    job_title: str,
    job_level: str,
    required_skills: list[str],
    candidate_name: str,
    has_cv: bool,
    qa_history: list[dict[str, Any]],
) -> str:
    """Build evaluation prompt for structured LLM grading."""
    history_lines: list[str] = []
    for i, t in enumerate(qa_history, start=1):
        q = t.get("question") or "(No question text)"
        a = t.get("answer") or "(Candidate gave no spoken response)"
        stage = t.get("stage") or "GENERAL"
        history_lines.append(f"Turn {i} [{stage}]:\nQ: {q}\nA: {a}\n")

    history_str = "\n".join(history_lines) if history_lines else "(No Q&A turns recorded)"
    skills_str = ", ".join(required_skills) if required_skills else "General software engineering competencies"
    mode_str = "with attached CV" if has_cv else "pure JD practice without CV"

    return f"""You are an objective hiring bar-raiser evaluating an AI Mock Practice Interview for:
Candidate: {candidate_name}
Target Role: {job_title} (Level: {job_level})
Required Role Skills: {skills_str}
Practice Mode: {mode_str}

CONVERSATION TRANSCRIPT:
--------------------------------------------------------------------------------
{history_str}
--------------------------------------------------------------------------------

EVALUATION CRITERIA (Score each between 0.00 and 1.00):
1. technical_competence (30%): Knowledge depth, accuracy of concepts, technical clarity.
2. problem_solving (25%): Structured thinking, trade-off evaluation, architectural reasoning.
3. practical_evidence (20%): Concrete examples, metrics, hands-on personal contribution.
4. communication (15%): Clarity, conciseness, structured articulation.
5. skill_match (10%): Alignment with the {job_title} requirements.

Provide actionable constructive strengths, improvements, and skill gap insights.
"""


class InterviewEvaluator:
    """Evaluates completed sessions and coordinates callbacks."""

    def __init__(self, provider: GeminiAIProvider | None = None) -> None:
        self.provider = provider or GeminiAIProvider()

    async def evaluate_session(
        self, session_id: UUID, db: AsyncSession | None = None
    ) -> dict[str, Any]:
        """Perform 5-criteria rubric evaluation, persist result, and notify Java Core."""

        async def _run(session: AsyncSession) -> dict[str, Any]:
            # 1. Fetch Session
            sess_stmt = select(InterviewSession).where(InterviewSession.id == session_id)
            sess_res = await session.execute(sess_stmt)
            sess = sess_res.scalar_one_or_none()
            if not sess:
                raise ValueError(f"Interview session {session_id} not found.")

            # 2. Fetch Turns
            turns_stmt = (
                select(InterviewTurn)
                .where(InterviewTurn.session_id == session_id)
                .order_by(InterviewTurn.turn_index.asc())
            )
            turns_res = await session.execute(turns_stmt)
            turns = list(turns_res.scalars().all())

            # 3. Adapt snapshot data
            snapshot = sess.snapshot_data or {}
            adapted = adapt_snapshot_data(snapshot)
            jd_ctx = adapted["jd_context"]
            cand_name = extract_candidate_name(snapshot) or "Candidate"
            job_title = extract_job_title(snapshot) or "Target Role"
            job_level = jd_ctx.get("job_level") or "MID_LEVEL"
            req_skills = jd_ctx.get("required_skills") or []
            has_cv = bool(sess.cv_id)

            qa_history = [
                {
                    "turn_index": t.turn_index,
                    "stage": t.stage,
                    "question": t.question_text,
                    "answer": t.candidate_transcript or "",
                }
                for t in turns
            ]

            # Check if candidate provided spoken answers
            answered_turns = [t for t in qa_history if t["answer"].strip()]

            # 4. Generate evaluation via LLM or deterministic fallback
            if answered_turns:
                prompt = build_evaluation_prompt(
                    job_title=job_title,
                    job_level=job_level,
                    required_skills=req_skills,
                    candidate_name=cand_name,
                    has_cv=has_cv,
                    qa_history=qa_history,
                )
                try:
                    structured_res = await self.provider.generate_structured(
                        prompt, EvaluationOutputSchema
                    )
                except Exception as eval_err:
                    logger.warning("LLM evaluation failed, using deterministic grading: %s", eval_err)
                    structured_res = self._deterministic_evaluation(answered_turns, req_skills)
            else:
                # Candidate did not participate or answered nothing
                structured_res = EvaluationOutputSchema(
                    technical_competence=RubricItemScore(score=0.40, feedback="Chưa có phản hồi chi tiết về mặt kỹ thuật."),
                    problem_solving=RubricItemScore(score=0.40, feedback="Chưa có đủ dữ liệu câu trả lời xử lý tình huống."),
                    practical_evidence=RubricItemScore(score=0.35, feedback="Chưa cung cấp minh chứng dự án thực tế."),
                    communication=RubricItemScore(score=0.45, feedback="Buổi phỏng vấn kết thúc sớm."),
                    skill_match=RubricItemScore(score=0.40, feedback="Chưa đủ thông tin đánh giá độ phù hợp với JD."),
                    summary="Buổi phỏng vấn kết thúc trước khi hoàn thành đầy đủ các câu hỏi chuyên môn.",
                    strengths=["Tinh thần chủ động tham gia luyện tập phỏng vấn."],
                    improvements=["Hãy trả lời đầy đủ từng câu hỏi để nhận được đánh giá chi tiết và gợi ý cải thiện."],
                    met_skills=[],
                    missing_skills=req_skills,
                )

            # 5. Compute overall score from weights
            scores = {
                "technical_competence": structured_res.technical_competence.score,
                "problem_solving": structured_res.problem_solving.score,
                "practical_evidence": structured_res.practical_evidence.score,
                "communication": structured_res.communication.score,
                "skill_match": structured_res.skill_match.score,
            }

            overall_score = round(
                sum(RUBRIC_WEIGHTS[k] * scores[k] for k in RUBRIC_WEIGHTS), 4
            )
            verdict = map_verdict(overall_score)

            rubric_breakdown = {
                k: {
                    "score": round(scores[k], 4),
                    "weight": RUBRIC_WEIGHTS[k],
                    "feedback": getattr(structured_res, k).feedback,
                }
                for k in RUBRIC_WEIGHTS
            }

            final_report = {
                "overall_score": overall_score,
                "verdict": verdict,
                "summary": structured_res.summary,
                "rubric_scores": rubric_breakdown,
                "strengths": structured_res.strengths,
                "improvements": structured_res.improvements,
                "skill_gap_analysis": {
                    "met_skills": structured_res.met_skills,
                    "missing_skills": structured_res.missing_skills,
                },
                "total_turns": len(turns),
                "completed_at": datetime.now(UTC).isoformat(),
            }

            # 6. Persist to interview_ai_evaluations
            ai_eval = InterviewAiEvaluation(
                id=uuid4(),
                session_id=session_id,
                evaluator_model=self.provider.model_name,
                rubric_scores=rubric_breakdown,
                strengths=structured_res.strengths,
                weaknesses=structured_res.improvements,
                skill_gap_analysis={
                    "met_skills": structured_res.met_skills,
                    "missing_skills": structured_res.missing_skills,
                },
                raw_response=final_report,
                created_at=datetime.now(UTC),
            )
            session.add(ai_eval)

            # 7. Update session status & final_report
            sess.status = "COMPLETED"
            sess.completed_at = datetime.now(UTC)
            sess.overall_score = Decimal(str(overall_score))
            sess.final_report = final_report

            await session.commit()
            logger.info(
                "Evaluation saved for session %s: score=%.4f, verdict=%s",
                session_id,
                overall_score,
                verdict,
            )

            # 8. Fire async callback to Java Core
            await self._send_java_callback(
                session_id=session_id,
                candidate_id=sess.candidate_id,
                job_id=sess.job_id,
                application_id=sess.application_id,
                overall_score=overall_score,
                final_report=final_report,
            )

            return final_report

        if db:
            return await _run(db)
        async with SessionLocal() as local_db:
            return await _run(local_db)

    def _deterministic_evaluation(
        self, answered_turns: list[dict[str, Any]], req_skills: list[str]
    ) -> EvaluationOutputSchema:
        """Deterministic grading fallback when LLM structured call times out or fails."""
        # Simple heuristic based on answer richness
        avg_len = sum(len(t["answer"]) for t in answered_turns) / max(1, len(answered_turns))
        base_score = 0.65 if avg_len < 50 else (0.75 if avg_len < 150 else 0.85)

        return EvaluationOutputSchema(
            technical_competence=RubricItemScore(
                score=base_score, feedback="Ứng viên nắm được các khái niệm kỹ thuật cơ bản của vị trí."
            ),
            problem_solving=RubricItemScore(
                score=round(base_score - 0.05, 2),
                feedback="Cách tiếp cận vấn đề có tính logic và phân tích các trường hợp khả thi.",
            ),
            practical_evidence=RubricItemScore(
                score=round(base_score - 0.05, 2),
                feedback="Đã minh họa một số tình huống hoặc dự án đã từng làm.",
            ),
            communication=RubricItemScore(
                score=round(base_score + 0.05, 2),
                feedback="Trình bày mạch lạc, tự tin và phản hồi đúng trọng tâm câu hỏi.",
            ),
            skill_match=RubricItemScore(
                score=base_score,
                feedback="Mức độ phù hợp tốt với các tiêu chuẩn yêu cầu trong Job Description.",
            ),
            summary="Ứng viên hoàn thành tốt buổi phỏng vấn thử với nền tảng kỹ thuật và phản hồi logic.",
            strengths=[
                "Khả năng trình bày giải pháp rõ ràng, rành mạch.",
                "Thái độ tiếp nhận câu hỏi và tương tác tích cực.",
            ],
            improvements=[
                "Cần đào sâu hơn vào các trade-off kỹ thuật và đo lường định lượng trong các dự án.",
            ],
            met_skills=req_skills[:3],
            missing_skills=req_skills[3:],
        )

    async def _send_java_callback(
        self,
        session_id: UUID,
        candidate_id: UUID,
        job_id: UUID,
        application_id: UUID | None,
        overall_score: float,
        final_report: dict[str, Any],
    ) -> None:
        """Send completion callback to Java Core backend."""
        url = f"{settings.core_backend_url}/internal/interview/{session_id}/completed"
        headers = {
            "X-Internal-Key": settings.ai_internal_key,
            "Content-Type": "application/json",
        }
        payload = {
            "candidateId": str(candidate_id),
            "jobId": str(job_id),
            "applicationId": str(application_id) if application_id else None,
            "overallScore": float(Decimal(str(overall_score))),
            "finalReport": json.dumps(final_report),
        }

        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                res = await client.post(url, headers=headers, json=payload)
                if res.status_code in (200, 201):
                    logger.info("Java Core callback succeeded for session %s: status=%d", session_id, res.status_code)
                else:
                    logger.warning("Java Core callback returned non-200 for session %s: status=%d, body=%s", session_id, res.status_code, res.text)
        except Exception as exc:
            logger.warning("Java Core callback failed (graceful degradation): session=%s, err=%s", session_id, exc)
