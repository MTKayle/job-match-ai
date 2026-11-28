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
from sqlalchemy import delete, select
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


class EvaluatedEvidenceItem(BaseModel):
    skill_name: str = Field(description="Tên kỹ năng hoặc tiêu chí năng lực (ví dụ: Java, Docker, Problem Solving)")
    claim: str = Field(description="Nhận định hoặc lập luận giải thích vì sao AI chấm điểm như vậy")
    evidence_quote: str = Field(description="Trích dẫn nguyên văn câu trả lời của ứng viên từ transcript làm căn cứ")
    turn_index: int | None = Field(default=None, description="Số thứ tự lượt hỏi đáp (turn index)")
    confidence_score: float = Field(default=0.8, ge=0.0, le=1.0, description="Điểm đánh giá năng lực cho kỹ năng/minh chứng này (0.00 đến 1.00)")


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
    evidences: list[EvaluatedEvidenceItem] = Field(
        default_factory=list,
        description="Danh sách các minh chứng trích dẫn kèm nhận định giải thích căn cứ chấm điểm của AI",
    )


def format_cv_for_evaluation(cv_context: dict[str, Any] | None) -> str:
    """Format structured CV context for the LLM evaluation prompt."""
    if not cv_context:
        return "(Không có dữ liệu CV)"
    lines: list[str] = []
    if cv_context.get("summary"):
        lines.append(f"- Tóm tắt hồ sơ CV: {cv_context['summary']}")
    skills = cv_context.get("skills") or []
    if skills:
        lines.append(f"- Kỹ năng đã khai báo trong CV: {', '.join(skills)}")
    exps = cv_context.get("experiences") or []
    if exps:
        lines.append("- Kinh nghiệm làm việc ghi trong CV:")
        for e in exps:
            comp = e.get("company") or "Công ty"
            title = e.get("title") or "Vị trí"
            desc = e.get("description") or ""
            techs = ", ".join(e.get("skills_used") or [])
            lines.append(f"  + {title} tại {comp}: {desc} (Công nghệ: {techs})")
    projs = cv_context.get("projects") or []
    if projs:
        lines.append("- Dự án nổi bật ghi trong CV:")
        for p in projs:
            name = p.get("name") or "Dự án"
            desc = p.get("description") or ""
            techs = ", ".join(p.get("technologies") or [])
            lines.append(f"  + {name}: {desc} (Công nghệ: {techs})")
    edus = cv_context.get("educations") or []
    if edus:
        lines.append("- Học vấn & Bằng cấp:")
        for ed in edus:
            if isinstance(ed, dict):
                lines.append(f"  + {ed.get('school', '')} - {ed.get('major', '')} ({ed.get('degree', '')})")
            elif isinstance(ed, str):
                lines.append(f"  + {ed}")
    certs = cv_context.get("certifications") or []
    if certs:
        lines.append(f"- Chứng chỉ: {', '.join(certs) if isinstance(certs, list) else certs}")
    return "\n".join(lines) if lines else "(Không có thông tin chi tiết trong CV)"


def build_evaluation_prompt(
    job_title: str,
    job_level: str,
    required_skills: list[str],
    candidate_name: str,
    has_cv: bool,
    qa_history: list[dict[str, Any]],
    cv_context: dict[str, Any] | None = None,
    evidence_ledger: list[dict[str, Any]] | None = None,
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
    mode_str = "Có đối chiếu hồ sơ CV (with attached CV)" if has_cv else "Phỏng vấn thuần túy theo JD (pure JD practice without CV)"

    cv_section = ""
    if has_cv and cv_context:
        formatted_cv = format_cv_for_evaluation(cv_context)
        cv_section = f"""
CANDIDATE ATTACHED CV DATA (DỮ LIỆU CV GỐC ĐÃ KHAI BÁO CỦA ỨNG VIÊN):
--------------------------------------------------------------------------------
{formatted_cv}
--------------------------------------------------------------------------------

QUY TẮC ĐỐI CHIẾU VÀ ĐÁNH GIÁ CV (BẮT BUỘC TUÂN THỦ NGHIÊM NGẶT):
1. ĐỐI CHIẾU CV DUY NHẤT TRONG GIAI ĐOẠN CV (CV_ASSESSMENT / CV_VERIFICATION):
   - Khi đánh giá và chấm điểm các lượt hỏi đáp (turns) thuộc giai đoạn CV, BẮT BUỘC phải đối chiếu trực tiếp câu trả lời của ứng viên với thông tin đã khai báo trong CV ở trên.
   - Kiểm tra tính xác thực, độ hiểu sâu về các công nghệ, dự án và vai trò mà ứng viên đã ghi trong CV. Đánh giá xem ứng viên có trả lời nhất quán và đúng thực chất năng lực như mô tả trong CV hay không. Nếu có mâu thuẫn hoặc phóng đại, hãy phản ánh rõ trong điểm số kỹ năng và evidence claim.
2. TUYỆT ĐỐI KHÔNG DÙNG CV ĐỂ ĐỐI CHIẾU HAY CHẤM Ở CÁC GIAI ĐOẠN KHÁC:
   - Trong các giai đoạn khác (như TECHNICAL_CHALLENGE / TECHNICAL_SKILL_ASSESSMENT, PROBLEM_SOLVING, SITUATIONAL, SYSTEM_DESIGN, BEHAVIORAL, CLOSING):
     TUYỆT ĐỐI KHÔNG đem thông tin trong CV ra so sánh hoặc trừ điểm nếu ứng viên giải quyết bài toán bằng cách khác trong CV.
   - Ở các giai đoạn này, phải chấm điểm 100% dựa trên chính tư duy, kiến thức kỹ thuật, chất lượng câu trả lời trong transcript so với yêu cầu của vị trí tuyển dụng (JD).
"""
    else:
        cv_section = """
PRACTICE MODE: Phỏng vấn thuần túy theo Job Description (Không có CV đính kèm). Đánh giá 100% dựa trên câu trả lời thực tế của ứng viên so với tiêu chuẩn vị trí tuyển dụng.
"""

    return f"""You are an objective hiring bar-raiser evaluating an AI Mock Practice Interview for:
Candidate: {candidate_name}
Target Role: {job_title} (Level: {job_level})
Required Role Skills: {skills_str}
Practice Mode: {mode_str}
{cv_section}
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

EXPLAINABLE EVIDENCE EXTRACTION RULES (RẤT QUAN TRỌNG):
- Đối với từng kỹ năng yêu cầu ({skills_str}) và các tình huống thực tế đã thảo luận:
  Hãy trích xuất danh sách `evidences` làm căn cứ minh chứng rõ ràng cho ứng viên:
  - `skill_name`: Tên kỹ năng hoặc chủ đề tương ứng (ví dụ: Java, Docker, PostgreSQL, Problem Solving, CV Verification).
  - `claim`: Nhận định/lập luận cụ thể giải thích vì sao bạn chấm điểm như vậy (khen ngợi kiến thức đúng hoặc chỉ rõ điểm thiếu sót/chưa đạt).
  - `evidence_quote`: Trích dẫn NGUYÊN VĂN câu nói của ứng viên từ transcript làm căn cứ xác thực (Ground Truth).
  - `turn_index`: Số thứ tự Turn mà ứng viên đưa ra câu nói đó.
  - `confidence_score`: Điểm số năng lực cho kỹ năng đó (0.00 đến 1.00).

Provide actionable constructive strengths, improvements, and skill gap insights.
Assess cumulatively and objectively from the full conversation transcript.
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
            competency_ledger = snapshot.get("adaptive_assessment", {})
            adapted = adapt_snapshot_data(snapshot)
            jd_ctx = adapted["jd_context"]
            cv_ctx = adapted.get("cv_context") or {}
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

            # Fetch all transcripts for this session
            transcripts_stmt = (
                select(InterviewTranscript)
                .where(InterviewTranscript.session_id == session_id)
                .order_by(InterviewTranscript.created_at.asc())
            )
            transcripts_res = await session.execute(transcripts_stmt)
            transcripts = list(transcripts_res.scalars().all())

            transcript_items = [
                {
                    "id": str(tr.id),
                    "speaker": tr.speaker,
                    "content": tr.content,
                    "created_at": tr.created_at.isoformat() if tr.created_at else None,
                    "start_time_ms": tr.start_time_ms,
                    "end_time_ms": tr.end_time_ms,
                }
                for tr in transcripts
            ]

            # Check if candidate provided spoken answers
            answered_turns = [t for t in qa_history if t["answer"].strip()]

            # 4. Generate evaluation via LLM or deterministic fallback
            if answered_turns:
                from app.services.usage_tracker import usage_scope

                prompt = build_evaluation_prompt(
                    job_title=job_title,
                    job_level=job_level,
                    required_skills=req_skills,
                    candidate_name=cand_name,
                    has_cv=has_cv,
                    qa_history=qa_history,
                    cv_context=cv_ctx,
                )
                try:
                    async with usage_scope(
                        "INTERVIEW_EVALUATION",
                        session_id=session_id,
                        candidate_id=getattr(sess, "candidate_id", None),
                        job_id=getattr(sess, "job_id", None),
                        session_ref=f"{session_id}:eval",
                    ):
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
                    evidences=[],
                )

            # 5. Persist explainable evidence items to interview_evidence table
            turn_map = {t.turn_index: t.id for t in turns}
            await session.execute(
                delete(InterviewEvidence).where(InterviewEvidence.session_id == session_id)
            )
            for ev in structured_res.evidences:
                turn_id = turn_map.get(ev.turn_index) if ev.turn_index else None
                evidence_row = InterviewEvidence(
                    id=uuid4(),
                    session_id=session_id,
                    turn_id=turn_id,
                    skill_name=ev.skill_name.strip()[:100],
                    claim=ev.claim.strip(),
                    evidence_quote=ev.evidence_quote.strip(),
                    confidence_score=Decimal(str(round(max(0.0, min(1.0, ev.confidence_score)), 4))),
                    created_at=datetime.now(UTC),
                )
                session.add(evidence_row)

            evidence_items = [
                {
                    "skill_name": ev.skill_name,
                    "claim": ev.claim,
                    "evidence_quote": ev.evidence_quote,
                    "turn_index": ev.turn_index,
                    "score": round(ev.confidence_score, 2),
                }
                for ev in structured_res.evidences
            ]

            # 6. Compute overall score from weights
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
                "evidence_count": len(evidence_items),
                "evidences": evidence_items,
                "transcripts": transcript_items,
                "qa_history": qa_history,
                "competency_assessments": competency_ledger.get("objectives", []),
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
        """Conservative fallback when semantic assessment is unavailable.

        Intelligently matches candidate turns to the evaluated skills instead of
        blindly picking the first turn.
        """
        base_score = 0.45

        fallback_evidences: list[EvaluatedEvidenceItem] = []
        for skill in req_skills[:6]:
            skill_lower = skill.lower()
            matched_turn = None
            for t in answered_turns:
                q_text = (t.get("question") or "").lower()
                a_text = (t.get("answer") or "").lower()
                if skill_lower in q_text or skill_lower in a_text:
                    matched_turn = t
                    break

            if matched_turn and matched_turn.get("answer", "").strip():
                ans_snippet = matched_turn["answer"].strip()
                is_unknown = any(
                    phrase in ans_snippet.lower()
                    for phrase in ["không biết", "chưa từng", "chưa bao giờ", "hoàn toàn không"]
                )
                fallback_evidences.append(
                    EvaluatedEvidenceItem(
                        skill_name=skill,
                        claim=(
                            f"Ứng viên chưa nắm vững hoặc chưa có kinh nghiệm thực tế với {skill}."
                            if is_unknown
                            else f"Ghi nhận phản hồi thực tế của ứng viên đối với câu hỏi về {skill}."
                        ),
                        evidence_quote=ans_snippet[:200],
                        turn_index=matched_turn.get("turn_index"),
                        confidence_score=0.35 if is_unknown else base_score,
                    )
                )
            else:
                fallback_evidences.append(
                    EvaluatedEvidenceItem(
                        skill_name=skill,
                        claim=f"Chưa ghi nhận câu trả lời phân tích chuyên sâu cho kỹ năng {skill}.",
                        evidence_quote="",
                        turn_index=None,
                        confidence_score=0.40,
                    )
                )

        return EvaluationOutputSchema(
            technical_competence=RubricItemScore(
                score=base_score, feedback="Không thể xác minh đầy đủ năng lực kỹ thuật khi đánh giá tự động không khả dụng."
            ),
            problem_solving=RubricItemScore(
                score=round(base_score - 0.05, 2),
                feedback="Cần đánh giá lại phần lập luận và đánh đổi kỹ thuật từ bằng chứng hội thoại.",
            ),
            practical_evidence=RubricItemScore(
                score=round(base_score - 0.05, 2),
                feedback="Không suy ra kinh nghiệm thực tế chỉ từ độ dài câu trả lời.",
            ),
            communication=RubricItemScore(
                score=round(base_score + 0.05, 2),
                feedback="Cần kiểm tra lại tính rõ ràng và mức độ liên quan qua đánh giá ngữ nghĩa.",
            ),
            skill_match=RubricItemScore(
                score=base_score,
                feedback="Mức độ phù hợp với JD chưa thể xác nhận đầy đủ khi không có đánh giá ngữ nghĩa.",
            ),
            summary="Đã có câu trả lời, nhưng hệ thống không thể thực hiện đánh giá ngữ nghĩa đầy đủ; kết luận được giữ ở mức thận trọng.",
            strengths=[],
            improvements=[
                "Thực hiện lại đánh giá ngữ nghĩa để xác nhận bằng chứng cho từng năng lực.",
            ],
            met_skills=[],
            missing_skills=req_skills,
            evidences=fallback_evidences,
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
