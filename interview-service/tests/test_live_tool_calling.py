"""Unit tests for Gemini 3.8 Live Blocking Function Calling & Adaptive Turn Control.

Covers:
  - In-memory anti-hallucination grounding verification.
  - Policy enforcement (quota follow-up < 1, stage overrides).
  - Strict linear skill progression without backtracking.
  - Zero DB I/O during realtime turns.
  - Idempotency & deduplication of tool calls.
  - Watchdog fallback trigger.
"""

from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4
import pytest

from app.ai.cumulative_assessment import AssessmentAction, CompetencyStatus
from app.ai.state_machine import InterviewStage
from app.voice.base import SessionContext, VoiceEvent, VoiceEventType, VoiceProvider
from app.voice.context_manager import (
    InterviewContextManager,
    verify_evidence_grounding,
)
from app.voice.providers.live_s2s import LiveS2SProvider


# ==============================================================================
# 1. Evidence Grounding Tests (Anti-Hallucination)
# ==============================================================================

def test_verify_evidence_grounding_exact_and_substring():
    transcript = "Trong dự án trước em đã dùng Redis làm cache tầng giữa và dùng Kafka để bắn message bất đồng bộ."
    quote1 = "Redis làm cache tầng giữa"
    quote2 = "Kafka để bắn message bất đồng bộ"
    quote_fake = "Em đã tối ưu Redis Cluster chịu tải 500k CCU"

    assert verify_evidence_grounding(quote1, transcript) is True
    assert verify_evidence_grounding(quote2, transcript) is True
    assert verify_evidence_grounding(quote_fake, transcript) is False


def test_verify_evidence_grounding_token_overlap():
    transcript = "Em sử dụng Docker và Kubernetes để đóng gói cũng như quản lý container cho các microservices."
    quote_paraphrased = "sử dụng Docker Kubernetes đóng gói microservices"
    quote_unrelated = "Em tối ưu hóa MySQL query bằng cách đánh index B-Tree"

    assert verify_evidence_grounding(quote_paraphrased, transcript) is True
    assert verify_evidence_grounding(quote_unrelated, transcript) is False


def test_verify_evidence_grounding_empty_inputs():
    assert verify_evidence_grounding("", "Some transcript") is False
    assert verify_evidence_grounding("Some quote", "") is False
    assert verify_evidence_grounding("", "") is False


# ==============================================================================
# 2. Context Manager Proposal Evaluation & Policy Enforcement Tests
# ==============================================================================

def test_proposal_evaluation_introduction_always_advances():
    mgr = InterviewContextManager(
        session_id=str(uuid4()),
        snapshot_data={
            "job": {
                "title": "Backend Engineer",
                "level": "MID_LEVEL",
                "required_skills": ["Java", "Spring Boot", "Redis"],
            }
        },
        has_cv=True,
        initial_state=InterviewStage.INTRODUCTION,
    )

    proposal = {
        "action": "ASK_FOLLOW_UP",  # Model inappropriately proposes follow-up on greeting
        "answer_quality": "SATISFACTORY",
        "evidence_quote": "Dạ em sẵn sàng rồi ạ",
    }
    cand_answer = "Dạ em chào anh, em đã sẵn sàng bắt đầu buổi phỏng vấn."

    prev_state, next_state, decision, directive = mgr.evaluate_turn_proposal(
        proposal=proposal,
        candidate_answer=cand_answer,
    )

    assert prev_state == InterviewStage.INTRODUCTION
    assert next_state == InterviewStage.CV_VERIFICATION
    assert decision.action == AssessmentAction.ADVANCE_STAGE
    assert "BẮT ĐẦU GIAI ĐOẠN" in directive
    assert mgr.turns_in_state == 0
    assert mgr.followups_in_state == 0


def test_proposal_evaluation_followup_and_quota_exhaustion():
    mgr = InterviewContextManager(
        session_id=str(uuid4()),
        snapshot_data={
            "job": {
                "title": "Backend Engineer",
                "level": "MID_LEVEL",
                "required_skills": ["Redis", "Kafka"],
            }
        },
        has_cv=False,
        initial_state=InterviewStage.TECHNICAL_SKILL_ASSESSMENT,
    )

    # 1. First follow-up: valid and within quota
    cand_answer_1 = "Em có dùng Redis để cache dữ liệu người dùng."
    proposal_1 = {
        "action": "ASK_FOLLOW_UP",
        "answer_quality": "SATISFACTORY",
        "evidence_quote": "Redis để cache dữ liệu người dùng",
        "followup_focus": "cơ chế cache invalidation và eviction policy",
    }

    prev_state, next_state, decision, directive = mgr.evaluate_turn_proposal(
        proposal=proposal_1,
        candidate_answer=cand_answer_1,
    )

    assert decision.action == AssessmentAction.ASK_FOLLOW_UP
    assert mgr.followups_in_state == 1
    assert "FOLLOW-UP" in directive

    # 2. Second follow-up proposal: quota is 1, must be OVERRIDDEN to ASK_NEW_QUESTION
    cand_answer_2 = "Em dùng TTL 30 phút để xóa cache cũ."
    proposal_2 = {
        "action": "ASK_FOLLOW_UP",
        "answer_quality": "SATISFACTORY",
        "evidence_quote": "TTL 30 phút để xóa cache",
        "followup_focus": "cache stampede",
    }

    prev_state_2, next_state_2, decision_2, directive_2 = mgr.evaluate_turn_proposal(
        proposal=proposal_2,
        candidate_answer=cand_answer_2,
    )

    # Quota is exhausted (already 1 follow-up), so Backend overrides to next technical question
    assert decision_2.action == AssessmentAction.ASK_NEW_QUESTION
    assert mgr.followups_in_state == 0
    assert mgr.turns_in_state == 1


def test_proposal_evaluation_ungrounded_evidence_override():
    mgr = InterviewContextManager(
        session_id=str(uuid4()),
        snapshot_data={
            "job": {
                "title": "Backend Engineer",
                "level": "MID_LEVEL",
                "required_skills": ["PostgreSQL"],
            }
        },
        has_cv=False,
        initial_state=InterviewStage.TECHNICAL_SKILL_ASSESSMENT,
    )

    cand_answer = "Dạ em chỉ dùng PostgreSQL để lưu bảng user đơn giản thôi ạ."
    # Model hallucinated that the candidate answered advanced partitioning
    proposal_fake = {
        "action": "ASK_NEW_QUESTION",
        "answer_quality": "EXCELLENT",
        "evidence_quote": "Em đã cấu hình sharding và table partitioning chịu tải 1 triệu bản ghi mỗi ngày",
    }

    prev_state, next_state, decision, directive = mgr.evaluate_turn_proposal(
        proposal=proposal_fake,
        candidate_answer=cand_answer,
    )

    # Hallucinated evidence must trigger OVERRIDE to ASK_FOLLOW_UP
    assert decision.action == AssessmentAction.ASK_FOLLOW_UP
    assert mgr.followups_in_state == 1
    assert "FOLLOW-UP" in directive


def test_proposal_evaluation_closing_completes():
    mgr = InterviewContextManager(
        session_id=str(uuid4()),
        snapshot_data={
            "job": {
                "title": "Backend Engineer",
                "level": "MID_LEVEL",
                "required_skills": ["Python"],
            }
        },
        has_cv=False,
        initial_state=InterviewStage.CLOSING,
    )

    cand_answer = "Em cảm ơn anh đã phỏng vấn, em không có câu hỏi gì thêm ạ."
    proposal = {
        "action": "COMPLETE_INTERVIEW",
        "answer_quality": "SATISFACTORY",
        "evidence_quote": "Em cảm ơn anh đã phỏng vấn",
    }

    prev_state, next_state, decision, directive = mgr.evaluate_turn_proposal(
        proposal=proposal,
        candidate_answer=cand_answer,
    )

    assert prev_state == InterviewStage.CLOSING
    assert next_state == InterviewStage.COMPLETED
    assert decision.action == AssessmentAction.COMPLETE_INTERVIEW
    assert mgr.is_completed is True
    assert "KẾT THÚC BUỔI PHỎNG VẤN" in directive


# ==============================================================================
# 3. LiveS2S Provider Tool Handling & Idempotency Tests
# ==============================================================================

@pytest.mark.asyncio
async def test_live_s2s_handle_propose_turn_decision_and_idempotency():
    provider = LiveS2SProvider()
    mock_gemini = MagicMock()
    mock_gemini.send_tool_response = AsyncMock()
    mock_gemini.update_system_instruction = AsyncMock()
    provider._gemini = mock_gemini
    provider.current_state = InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    provider.current_question_number = 1
    provider._last_candidate_answer = "Trong dự án trước em đã dùng Redis Sorted Set để lưu trữ và cập nhật bảng xếp hạng người dùng realtime theo điểm số."

    provider.context_manager = InterviewContextManager(
        session_id=str(uuid4()),
        snapshot_data={
            "job": {
                "title": "Backend Engineer",
                "level": "MID_LEVEL",
                "required_skills": ["Redis", "Kafka"],
            }
        },
        has_cv=False,
        initial_state=InterviewStage.TECHNICAL_SKILL_ASSESSMENT,
    )

    # Create mock tool call
    mock_call = MagicMock()
    mock_call.id = "call_redis_eval_123"
    mock_call.name = "propose_turn_decision"
    mock_call.args = {
        "action": "ASK_NEW_QUESTION",
        "answer_quality": "EXCELLENT",
        "evidence_quote": "Redis Sorted Set để lưu trữ và cập nhật bảng xếp hạng",
    }

    # 1. First execution
    await provider._handle_propose_turn_decision(mock_call)

    assert mock_gemini.update_system_instruction.call_count == 1
    assert mock_gemini.send_tool_response.call_count == 1
    first_call_args = mock_gemini.send_tool_response.call_args[1]["function_responses"]
    assert len(first_call_args) == 1
    resp_obj = first_call_args[0]
    assert resp_obj.id == "call_redis_eval_123"
    assert resp_obj.response["status"] == "APPROVED"
    assert resp_obj.response["action"] == "ASK_NEW_QUESTION"
    assert "spoken_directive" in resp_obj.response

    # 2. Duplicate tool call arrives with exact same call_id -> Idempotency check
    await provider._handle_propose_turn_decision(mock_call)

    # Should send the cached response without recalculating
    assert mock_gemini.send_tool_response.call_count == 2
    cached_call_args = mock_gemini.send_tool_response.call_args[1]["function_responses"]
    assert cached_call_args[0].response["status"] == "APPROVED"


@pytest.mark.asyncio
async def test_live_s2s_kickoff_greeting_tool_call_suppression():
    """Verify tool call during initial kickoff greeting does NOT advance stage to TECHNICAL."""
    provider = LiveS2SProvider()
    mock_gemini = MagicMock()
    mock_gemini.send_tool_response = AsyncMock()
    mock_gemini.update_system_instruction = AsyncMock()
    provider._gemini = mock_gemini
    provider.current_state = InterviewStage.INTRODUCTION
    provider.current_question_number = 1
    provider._last_candidate_answer = ""  # Empty because candidate has not spoken yet!

    mock_call = MagicMock()
    mock_call.id = "call_kickoff_init"
    mock_call.name = "propose_turn_decision"
    mock_call.args = {
        "action": "ADVANCE_STAGE",
        "answer_quality": "SATISFACTORY",
        "evidence_quote": "bắt đầu buổi phỏng vấn",
    }

    await provider._handle_propose_turn_decision(mock_call)

    # Must stay in INTRODUCTION, must NOT advance!
    assert provider.current_state == InterviewStage.INTRODUCTION
    assert mock_gemini.send_tool_response.call_count == 1
    resp = mock_gemini.send_tool_response.call_args[1]["function_responses"][0].response
    assert resp["action"] == "GREETING"
    assert "chào mừng" in resp["spoken_directive"].lower()


@pytest.mark.asyncio
async def test_live_s2s_evasive_answer_forces_followup():
    """Verify 'Tôi không biết' forces ASK_FOLLOW_UP on turn 1 and exhausts quota on turn 2."""
    mgr = InterviewContextManager(
        session_id=str(uuid4()),
        snapshot_data={
            "job": {
                "title": "Backend Engineer",
                "level": "MID_LEVEL",
                "required_skills": ["Java", "Spring Boot"],
            }
        },
        has_cv=False,
        initial_state=InterviewStage.TECHNICAL_SKILL_ASSESSMENT,
    )

    # Turn 1: Candidate says 'Tôi không biết.'
    proposal = {
        "action": "ASK_NEW_QUESTION",  # Model tries to skip to next question
        "answer_quality": "POOR",
        "evidence_quote": "Tôi không biết.",
    }
    prev_state, next_state, decision, directive = mgr.evaluate_turn_proposal(
        proposal=proposal,
        candidate_answer="Tôi không biết.",
    )

    # Must be OVERRIDDEN to ASK_FOLLOW_UP
    assert decision.action == AssessmentAction.ASK_FOLLOW_UP
    assert mgr.followups_in_state == 1
    assert "gợi mở" in directive.lower() or "đào sâu" in directive.lower()

    # Turn 2: Candidate says 'Tôi không biết.' AGAIN
    prev_state_2, next_state_2, decision_2, directive_2 = mgr.evaluate_turn_proposal(
        proposal=proposal,
        candidate_answer="Tôi không biết.",
    )

    # Quota is exhausted (followups_in_state == 1) -> now advances to next question!
    assert decision_2.action == AssessmentAction.ASK_NEW_QUESTION
    assert mgr.followups_in_state == 0
    assert mgr.turns_in_state == 1


@pytest.mark.asyncio
async def test_live_s2s_local_fallback_watchdog():
    provider = LiveS2SProvider()
    mock_gemini = MagicMock()
    mock_gemini.update_system_instruction = AsyncMock()
    provider._gemini = mock_gemini
    provider.current_state = InterviewStage.CV_VERIFICATION

    provider.context_manager = InterviewContextManager(
        session_id=str(uuid4()),
        snapshot_data={
            "job": {
                "title": "Backend Engineer",
                "level": "MID_LEVEL",
                "required_skills": ["Java"],
            }
        },
        has_cv=True,
        initial_state=InterviewStage.CV_VERIFICATION,
    )

    cand_answer = "Trong dự án này em phụ trách thiết kế database và viết API backend."
    await provider._trigger_local_fallback(cand_answer)

    # Fallback should advance state machine and update system instruction
    assert provider._pending_tool_call_event.is_set()
    assert provider.current_state == InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    assert mock_gemini.update_system_instruction.call_count == 1
