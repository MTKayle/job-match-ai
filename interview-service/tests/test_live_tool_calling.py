"""Unit tests for Gemini 3.8 Live Blocking Function Calling & Adaptive Turn Control.

Covers:
  - In-memory anti-hallucination grounding verification.
  - Policy enforcement (quota follow-up < 1, stage overrides).
  - Strict linear skill progression without backtracking.
  - Zero DB I/O during realtime turns.
  - Idempotency & deduplication of tool calls.
  - Watchdog fallback trigger.
"""

import asyncio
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
        main_questions_per_skill=1,
        max_followups_per_question=1,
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
        main_questions_per_skill=1,
        max_followups_per_question=1,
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
        cv_questions_target=1,
    )

    cand_answer = "Trong dự án này em phụ trách thiết kế database và viết API backend."
    await provider._trigger_local_fallback(cand_answer)

    # Fallback should advance state machine and update system instruction
    assert provider._pending_tool_call_event.is_set()
    assert provider.current_state == InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    assert mock_gemini.update_system_instruction.call_count == 1


def test_all_skills_traversed_before_advancing_to_problem_solving():
    """Verify that TECHNICAL_SKILL_ASSESSMENT asks every required skill in JD before advancing."""
    mgr = InterviewContextManager(
        session_id=str(uuid4()),
        snapshot_data={
            "job": {
                "title": "Backend Engineer",
                "level": "SENIOR",
                "required_skills": ["Java", "Spring Boot", "PostgreSQL", "Docker"],
            }
        },
        has_cv=False,
        initial_state=InterviewStage.TECHNICAL_SKILL_ASSESSMENT,
        main_questions_per_skill=1,
    )

    # 1. Skill 1: Java
    assert mgr.current_objective == "Java"
    ans_1 = "Java quản lý bộ nhớ thông qua JVM Heap và Garbage Collection tự động dọn dẹp các đối tượng không dùng."
    prop_1 = {
        "action": "ADVANCE_STAGE",  # Model mistakenly proposes early stage advance
        "answer_quality": "EXCELLENT",
        "evidence_quote": "Java quản lý bộ nhớ thông qua JVM Heap và Garbage Collection",
    }
    prev, next_st, dec_1, dir_1 = mgr.evaluate_turn_proposal(prop_1, ans_1)
    # Backend overrides early advance because remaining skills exist!
    assert dec_1.action == AssessmentAction.ASK_NEW_QUESTION
    assert mgr.current_objective == "Spring Boot"
    assert next_st == InterviewStage.TECHNICAL_SKILL_ASSESSMENT

    # 2. Skill 2: Spring Boot
    ans_2 = "Spring Boot sử dụng Autowiring và Inversion of Control để quản lý vòng đời của Bean."
    prop_2 = {
        "action": "ASK_NEW_QUESTION",
        "answer_quality": "SATISFACTORY",
        "evidence_quote": "Spring Boot sử dụng Autowiring và Inversion of Control",
    }
    prev, next_st, dec_2, dir_2 = mgr.evaluate_turn_proposal(prop_2, ans_2)
    assert dec_2.action == AssessmentAction.ASK_NEW_QUESTION
    assert mgr.current_objective == "PostgreSQL"
    assert next_st == InterviewStage.TECHNICAL_SKILL_ASSESSMENT

    # 3. Skill 3: PostgreSQL
    ans_3 = "PostgreSQL hỗ trợ MVCC để quản lý transaction đồng thời mà không bị lock bảng."
    prop_3 = {
        "action": "ASK_NEW_QUESTION",
        "answer_quality": "SATISFACTORY",
        "evidence_quote": "PostgreSQL hỗ trợ MVCC để quản lý transaction đồng thời",
    }
    prev, next_st, dec_3, dir_3 = mgr.evaluate_turn_proposal(prop_3, ans_3)
    assert dec_3.action == AssessmentAction.ASK_NEW_QUESTION
    assert mgr.current_objective == "Docker"
    assert next_st == InterviewStage.TECHNICAL_SKILL_ASSESSMENT

    # 4. Skill 4: Docker (Final skill)
    ans_4 = "Docker sử dụng Linux cgroups và namespaces để cô lập tiến trình và giới hạn tài nguyên CPU, RAM."
    prop_4 = {
        "action": "ASK_NEW_QUESTION",
        "answer_quality": "EXCELLENT",
        "evidence_quote": "Docker sử dụng Linux cgroups và namespaces để cô lập tiến trình",
    }
    prev, next_st, dec_4, dir_4 = mgr.evaluate_turn_proposal(prop_4, ans_4)
    # ALL 4 skills evaluated -> ONLY NOW does it advance to PROBLEM_SOLVING!
    assert dec_4.action == AssessmentAction.ADVANCE_STAGE
    assert next_st == InterviewStage.PROBLEM_SOLVING
    assert mgr.current_objective == "Problem solving"


def test_short_answer_triggers_followup_probe():
    """Verify that a brief answer like 'Được.' or 'Không.' to a technical question is treated as a real answer and triggers follow-up probe if quota permits."""
    mgr = InterviewContextManager(
        session_id=str(uuid4()),
        snapshot_data={
            "job": {
                "title": "Backend Engineer",
                "level": "JUNIOR",
                "required_skills": ["GitHub"],
            }
        },
        has_cv=False,
        initial_state=InterviewStage.TECHNICAL_SKILL_ASSESSMENT,
    )

    prop = {
        "action": "ASK_NEW_QUESTION",
        "answer_quality": "POOR",
        "evidence_quote": "được",
    }
    prev, next_st, dec, directive = mgr.evaluate_turn_proposal(prop, "Được.")
    # Because answer is very brief (< 12 words), Rule C enforces ASK_FOLLOW_UP to probe candidate
    assert dec.action == AssessmentAction.ASK_FOLLOW_UP
    assert mgr.followups_in_state == 1
    assert "HÀNH ĐỘNG: ĐẶT CÂU HỎI ĐÀO SÂU" in directive


@pytest.mark.asyncio
async def test_handle_speech_ended_emits_final_transcript():
    """Verify that handle_speech_ended guarantees emitting CANDIDATE_TRANSCRIPT_FINAL to frontend."""
    provider = LiveS2SProvider()
    events_emitted = []

    async def _on_event(event: VoiceEvent):
        events_emitted.append(event)

    provider._on_event = _on_event
    provider.current_state = InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    provider._latest_interim_text = "Dùng Git stash."
    mock_gemini = MagicMock()
    mock_gemini.send_text = AsyncMock()
    provider._gemini = mock_gemini
    provider._pending_tool_call_event.set()  # Prevent watchdog timeout

    await provider.handle_speech_ended()

    # Verify that CANDIDATE_TRANSCRIPT_FINAL was emitted with "Dùng Git stash."
    final_events = [e for e in events_emitted if e.type == VoiceEventType.CANDIDATE_TRANSCRIPT_FINAL]
    assert len(final_events) >= 1
    assert final_events[0].data["text"] == "Dùng Git stash."
    assert final_events[0].data["isInterim"] is False


@pytest.mark.asyncio
async def test_late_tool_call_after_fallback_is_suppressed():
    """Verify that a delayed tool call arriving after watchdog fallback does not re-advance state."""
    provider = LiveS2SProvider()
    mock_gemini = MagicMock()
    mock_gemini.send_tool_response = AsyncMock()
    provider._gemini = mock_gemini
    provider.current_state = InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    provider.current_question_number = 5
    provider._last_candidate_answer = "Tôi không biết."

    # Simulate that fallback watchdog already processed turn 5
    provider._fallback_executed_for_turn = 5
    provider._awaiting_decision_turn = -1
    provider._last_fallback_directive = "Directive from fallback"

    # Now a late tool call arrives for turn 5
    mock_call = MagicMock()
    mock_call.id = "call_late_123"
    mock_call.name = "propose_turn_decision"
    mock_call.args = {"action": "ADVANCE_STAGE"}

    await provider._handle_propose_turn_decision(mock_call)

    # State must NOT have advanced
    assert provider.current_state == InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    # Tool response must be sent to unblock Gemini Live
    assert mock_gemini.send_tool_response.call_count == 1
    call_args = mock_gemini.send_tool_response.call_args[1]["function_responses"][0]
    assert call_args.response["action"] == "FALLBACK_PROCEED"


@pytest.mark.asyncio
async def test_subsequent_turn_not_suppressed_after_previous_turn_fallback():
    """Verify that after turn 5 falls back, turn 6 tool call is processed normally and NOT suppressed."""
    provider = LiveS2SProvider()
    mock_gemini = MagicMock()
    mock_gemini.send_tool_response = AsyncMock()
    mock_gemini.update_system_instruction = AsyncMock()
    provider._gemini = mock_gemini
    provider.current_state = InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    provider.current_question_number = 6

    # Previous turn 5 fell back
    provider._fallback_executed_for_turn = 5
    # Turn 6 is now awaiting decision
    provider._awaiting_decision_turn = 6
    provider._last_candidate_answer = "Tôi dùng Redis."

    mock_call = MagicMock()
    mock_call.id = "call_turn6_456"
    mock_call.name = "propose_turn_decision"
    mock_call.args = {
        "action": "ASK_NEW_QUESTION",
        "answer_quality": "SATISFACTORY",
        "evidence_quote": "Tôi dùng Redis",
    }

    await provider._handle_propose_turn_decision(mock_call)

    # Tool response must be sent with regular approval, NOT FALLBACK_PROCEED
    assert mock_gemini.send_tool_response.call_count == 1
    call_args = mock_gemini.send_tool_response.call_args[1]["function_responses"][0]
    assert call_args.response["action"] != "FALLBACK_PROCEED"
    assert provider._awaiting_decision_turn == -1


@pytest.mark.asyncio
async def test_fallback_emits_gemini_context_updated():
    """Verify that _trigger_local_fallback emits GEMINI_CONTEXT_UPDATED event to frontend."""
    provider = LiveS2SProvider()
    events_emitted = []

    async def _on_event(event: VoiceEvent):
        events_emitted.append(event)

    provider._on_event = _on_event
    mock_gemini = MagicMock()
    mock_gemini.update_system_instruction = AsyncMock()
    provider._gemini = mock_gemini
    provider.current_state = InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    provider.current_question_number = 7

    await provider._trigger_local_fallback("Tôi không biết.", fallback_turn=7)

    # Must emit GEMINI_CONTEXT_UPDATED event and trigger Gemini speech via send_text
    updated_events = [e for e in events_emitted if e.type == VoiceEventType.GEMINI_CONTEXT_UPDATED]
    assert len(updated_events) >= 1
    assert updated_events[0].data["turn"] == provider.current_question_number
    assert mock_gemini.send_text.call_count == 1


@pytest.mark.asyncio
async def test_ungated_ai_output_suppressed_and_triggers_immediate_fallback():
    """Verify rogue AI speech emitted before propose_turn_decision is suppressed and forces immediate fallback."""
    provider = LiveS2SProvider()
    events_emitted = []

    async def _on_event(event: VoiceEvent):
        events_emitted.append(event)

    provider._on_event = _on_event
    mock_gemini = MagicMock()
    mock_gemini.send_activity_start = AsyncMock()
    mock_gemini.update_system_instruction = AsyncMock()
    mock_gemini.send_text = AsyncMock()

    rogue_part = MagicMock()
    rogue_part.inline_data = MagicMock(data=b"\x01\x02")
    rogue_content = MagicMock(
        model_turn=MagicMock(parts=[rogue_part]),
        output_transcription=MagicMock(text="Câu hỏi cache tự phát không qua tool?"),
        interim_input_transcription=None,
        input_transcription=None,
        interrupted=False,
        turn_complete=True,
    )
    rogue_response = MagicMock(tool_call=None, server_content=rogue_content, usage_metadata=None)

    async def _recv():
        await asyncio.sleep(0.02)
        yield rogue_response

    mock_gemini.receive = _recv
    provider._gemini = mock_gemini
    provider._tracker = MagicMock()
    provider._tracker.current_turn_id = uuid4()
    provider._tracker.on_candidate_transcript = AsyncMock()
    provider._tracker.flush_candidate_transcript = AsyncMock()
    provider._tracker.finalize_current_turn = AsyncMock()
    provider._tracker.on_ai_transcript = AsyncMock()
    provider._tracker.flush_ai_transcript = AsyncMock()
    provider._tracker.init_turn = AsyncMock()

    provider.context_manager = InterviewContextManager(
        session_id=str(uuid4()),
        snapshot_data={
            "job": {"title": "Intern Backend Developer", "level": "INTERN", "required_skills": ["System Design"]}
        },
        has_cv=False,
        initial_state=InterviewStage.TECHNICAL_SKILL_ASSESSMENT,
        main_questions_per_skill=1,
    )
    provider.current_state = InterviewStage.TECHNICAL_SKILL_ASSESSMENT

    recv_task = asyncio.create_task(provider._gemini_to_candidate_loop())
    try:
        # 16-word answer completes the final technical skill -> must transition to PROBLEM_SOLVING Câu 1
        await provider.handle_text_input(
            "Khi lưu lượng tăng cao chúng ta sử dụng caching kết hợp load balancer để bảo vệ database khỏi nghẽn cổ chai."
        )
    finally:
        recv_task.cancel()
        try:
            await recv_task
        except asyncio.CancelledError:
            pass

    # Rogue AI audio/transcript must be completely suppressed and never written to tracker
    assert provider._tracker.on_ai_transcript.call_count == 0
    assert not [e for e in events_emitted if e.type in (VoiceEventType.AI_AUDIO_CHUNK, VoiceEventType.AI_TRANSCRIPT_SEGMENT)]
    # Fallback must advance to PROBLEM_SOLVING Q1, sync tracker stage, and send_text to speak Q1
    assert provider.current_state == InterviewStage.PROBLEM_SOLVING
    assert provider.context_manager.problem_solving_question_index == 1
    provider._tracker.init_turn.assert_awaited_with(stage=InterviewStage.PROBLEM_SOLVING)
    assert mock_gemini.send_text.call_count == 2  # 1st for candidate answer, 2nd for fallback directive


@pytest.mark.asyncio
async def test_gemini_live_session_enables_context_window_compression():
    """Verify GeminiLiveSession configures ContextWindowCompressionConfig with SlidingWindow."""
    from unittest.mock import patch
    from app.ai.live_client import GeminiLiveSession, settings

    mock_session = MagicMock()
    mock_cm = MagicMock()
    mock_cm.__aenter__ = AsyncMock(return_value=mock_session)
    mock_cm.__aexit__ = AsyncMock(return_value=False)

    mock_client = MagicMock()
    mock_client.aio.live.connect = MagicMock(return_value=mock_cm)

    with patch.object(settings, "gemini_api_key", "test-key"), \
         patch("app.ai.live_client.genai.Client", return_value=mock_client):
        async with GeminiLiveSession(
            session_id=uuid4(),
            snapshot_data={"job": {"title": "Backend Engineer", "level": "JUNIOR", "required_skills": ["Java"]}},
            has_cv=False,
            language="vi",
        ):
            pass

    mock_client.aio.live.connect.assert_called_once()
    cfg = mock_client.aio.live.connect.call_args.kwargs["config"]
    assert cfg.context_window_compression is not None
    assert cfg.context_window_compression.trigger_tokens == 6000
    assert cfg.context_window_compression.sliding_window is not None
    assert cfg.context_window_compression.sliding_window.target_tokens == 3000
    assert cfg.input_audio_transcription is None
    assert cfg.output_audio_transcription is not None


@pytest.mark.asyncio
async def test_live_s2s_skips_context_update_when_stage_and_objective_unchanged():
    """Follow-ups/clarifications within the same stage+objective rely on tool_response without resending full SI."""
    provider = LiveS2SProvider()
    events_emitted = []

    async def _on_event(event: VoiceEvent):
        events_emitted.append(event)

    provider._on_event = _on_event
    mock_gemini = MagicMock()
    mock_gemini.send_tool_response = AsyncMock()
    mock_gemini.update_system_instruction = AsyncMock()
    provider._gemini = mock_gemini
    provider.current_state = InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    provider.current_question_number = 2
    provider._last_candidate_answer = "Em dùng Redis nhưng chưa nhớ rõ TTL."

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

    followup_call = MagicMock()
    followup_call.id = "call_followup_same_obj"
    followup_call.name = "propose_turn_decision"
    followup_call.args = {
        "action": "ASK_FOLLOW_UP",
        "answer_quality": "PARTIAL",
        "evidence_quote": "chưa nhớ rõ TTL",
    }

    await provider._handle_propose_turn_decision(followup_call)

    # Same stage (TECHNICAL) & same objective (Redis, main_q 1) -> skip full SI resend!
    mock_gemini.update_system_instruction.assert_not_called()
    assert not [e for e in events_emitted if e.type == VoiceEventType.GEMINI_CONTEXT_UPDATED]
    assert mock_gemini.send_tool_response.call_count == 1
    resp = mock_gemini.send_tool_response.call_args[1]["function_responses"][0].response
    assert resp["action"] == "ASK_FOLLOW_UP"
    assert resp["spoken_directive"]

    # Now advance to next question -> objective/main_q changes -> MUST call send_context_update!
    provider._last_candidate_answer = (
        "Trong dự án trước em đã dùng Redis Sorted Set kết hợp TTL tự động xóa key hết hạn "
        "để lưu trữ và cập nhật bảng xếp hạng người dùng realtime theo điểm số tránh OOM."
    )
    next_q_call = MagicMock()
    next_q_call.id = "call_next_main_q"
    next_q_call.name = "propose_turn_decision"
    next_q_call.args = {
        "action": "ASK_NEW_QUESTION",
        "answer_quality": "EXCELLENT",
        "evidence_quote": "Redis Sorted Set kết hợp TTL tự động xóa key hết hạn",
    }

    await provider._handle_propose_turn_decision(next_q_call)
    assert mock_gemini.update_system_instruction.call_count == 1
    assert len([e for e in events_emitted if e.type == VoiceEventType.GEMINI_CONTEXT_UPDATED]) == 1


@pytest.mark.asyncio
async def test_live_s2s_session_handoff_rotates_websocket_on_stage_boundary_and_interval():
    """Verify Session Handoff opens a fresh GeminiLiveSession on stage transitions and turn intervals."""
    created_sessions = []

    def _factory(session_id, snapshot_data, has_cv, language="vi", initial_state="INTRODUCTION", system_instruction=None):
        sess = MagicMock()
        sess.session_id = session_id
        sess._system_instruction = system_instruction
        sess.__aenter__ = AsyncMock(return_value=sess)
        sess.__aexit__ = AsyncMock(return_value=False)
        sess.send_text = AsyncMock()
        sess.send_tool_response = AsyncMock()
        sess.update_system_instruction = AsyncMock()
        created_sessions.append(sess)
        return sess

    provider = LiveS2SProvider(live_session_factory=_factory)
    events_emitted = []

    async def _on_event(event: VoiceEvent):
        events_emitted.append(event)

    provider._on_event = _on_event
    old_gemini = _factory("s1", {}, False, "vi", InterviewStage.CV_VERIFICATION)
    provider._gemini = old_gemini
    provider._usage_tracker = MagicMock()
    provider.current_state = InterviewStage.CV_VERIFICATION
    provider._last_candidate_answer = (
        "Trong dự án này em trực tiếp xây dựng REST API bằng FastAPI và tối ưu truy vấn PostgreSQL."
    )

    provider.context_manager = InterviewContextManager(
        session_id=str(uuid4()),
        snapshot_data={
            "job": {"title": "Backend Engineer", "level": "JUNIOR", "required_skills": ["Java", "Redis"]},
            "cv": {"projects": [{"name": "ShopAPI", "description": "Ecommerce backend"}]},
        },
        has_cv=True,
        initial_state=InterviewStage.CV_VERIFICATION,
        cv_questions_target=1,
    )
    provider.context_manager.record_ai_question("Hãy chia sẻ vai trò của bạn trong dự án ShopAPI?")

    # 1. Stage transition CV_VERIFICATION -> TECHNICAL_SKILL_ASSESSMENT triggers Handoff!
    call_stage = MagicMock()
    call_stage.id = "call_handoff_stage"
    call_stage.name = "propose_turn_decision"
    call_stage.args = {
        "action": "ADVANCE_STAGE",
        "answer_quality": "EXCELLENT",
        "evidence_quote": "xây dựng REST API bằng FastAPI và tối ưu truy vấn PostgreSQL",
    }

    await provider._handle_propose_turn_decision(call_stage)

    assert provider.current_state == InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    assert len(created_sessions) == 2
    new_sess_1 = created_sessions[1]
    assert provider._gemini is new_sess_1
    assert provider._turns_since_handoff == 0
    old_gemini.__aexit__.assert_awaited_once()
    new_sess_1.__aenter__.assert_awaited_once()
    assert new_sess_1._system_instruction is not None
    assert "CV verification" in new_sess_1._system_instruction
    new_sess_1.send_text.assert_awaited_once()
    old_gemini.send_tool_response.assert_not_called()
    provider._usage_tracker.record_handoff.assert_called_once()
    handoff_events = [e for e in events_emitted if e.type == VoiceEventType.GEMINI_CONTEXT_UPDATED and e.data.get("handoff")]
    assert len(handoff_events) == 1

    # 2. Periodic interval (4 turns) inside TECHNICAL_SKILL_ASSESSMENT triggers another Handoff
    provider._handoff_pending_directive = ""
    provider._awaiting_decision_turn = 5
    provider._turns_since_handoff = 3
    provider._last_candidate_answer = "Java dùng JVM để biên dịch bytecode và thu gom rác tự động qua Garbage Collector."
    call_interval = MagicMock()
    call_interval.id = "call_handoff_interval"
    call_interval.name = "propose_turn_decision"
    call_interval.args = {
        "action": "ASK_NEW_QUESTION",
        "answer_quality": "SATISFACTORY",
        "evidence_quote": "Java dùng JVM để biên dịch bytecode",
    }
    await provider._handle_propose_turn_decision(call_interval)

    assert len(created_sessions) == 3
    assert provider._gemini is created_sessions[2]
    assert provider._turns_since_handoff == 0
    new_sess_1.__aexit__.assert_awaited_once()


@pytest.mark.asyncio
async def test_live_s2s_session_handoff_failure_falls_back_gracefully():
    """If opening the fresh handoff WebSocket fails, keep old session and respond via send_tool_response."""
    def _failing_factory(*args, **kwargs):
        sess = MagicMock()
        sess.__aenter__ = AsyncMock(side_effect=RuntimeError("WS connect failed"))
        sess.__aexit__ = AsyncMock(return_value=False)
        return sess

    provider = LiveS2SProvider(live_session_factory=_failing_factory)
    old_gemini = MagicMock()
    old_gemini.update_system_instruction = AsyncMock()
    old_gemini.send_tool_response = AsyncMock()
    provider._gemini = old_gemini
    provider.current_state = InterviewStage.CV_VERIFICATION
    provider._last_candidate_answer = (
        "Em đã thiết kế kiến trúc microservice với Kafka và tối ưu truy vấn database trong dự án."
    )
    provider.context_manager = InterviewContextManager(
        session_id=str(uuid4()),
        snapshot_data={
            "job": {"title": "Backend Engineer", "level": "JUNIOR", "required_skills": ["Java"]},
            "cv": {"projects": [{"name": "ShopAPI", "description": "Ecommerce backend"}]},
        },
        has_cv=True,
        initial_state=InterviewStage.CV_VERIFICATION,
        cv_questions_target=1,
    )

    call = MagicMock()
    call.id = "call_fail_handoff"
    call.name = "propose_turn_decision"
    call.args = {
        "action": "ADVANCE_STAGE",
        "answer_quality": "EXCELLENT",
        "evidence_quote": "thiết kế kiến trúc microservice với Kafka",
    }
    await provider._handle_propose_turn_decision(call)

    assert provider._gemini is old_gemini
    old_gemini.update_system_instruction.assert_awaited_once()
    old_gemini.send_tool_response.assert_awaited_once()


@pytest.mark.asyncio
async def test_live_s2s_handoff_receive_loop_preserves_exact_usage_across_sessions():
    """Verify _gemini_to_candidate_loop seamlessly follows handoff and logs exact pre/post-handoff usage."""
    from types import SimpleNamespace
    from unittest.mock import patch
    from app.services.usage_tracker import LiveSessionUsageAccumulator

    sid = str(uuid4())
    dispatched: list[dict] = []

    def _usage(prompt_tok, audio_in_tok, resp_tok, audio_out_tok, thoughts_tok):
        return SimpleNamespace(
            prompt_token_count=prompt_tok,
            response_token_count=resp_tok,
            cached_content_token_count=0,
            thoughts_token_count=thoughts_tok,
            tool_use_prompt_token_count=0,
            prompt_tokens_details=[
                SimpleNamespace(modality="TEXT", token_count=max(0, prompt_tok - audio_in_tok)),
                SimpleNamespace(modality="AUDIO", token_count=audio_in_tok),
            ],
            response_tokens_details=[
                SimpleNamespace(modality="TEXT", token_count=max(0, resp_tok - audio_out_tok)),
                SimpleNamespace(modality="AUDIO", token_count=audio_out_tok),
            ],
        )

    sessions = []

    def _factory(session_id, snapshot_data, has_cv, language="vi", initial_state="INTRODUCTION", system_instruction=None):
        idx = len(sessions)
        sess = MagicMock()
        sess._system_instruction = system_instruction
        sess.__aenter__ = AsyncMock(return_value=sess)
        sess.__aexit__ = AsyncMock(return_value=False)
        sess.send_text = AsyncMock()
        sess.send_tool_response = AsyncMock()
        sess.update_system_instruction = AsyncMock()

        if idx == 0:
            tool_call = SimpleNamespace(
                id="call_handoff_loop",
                name="propose_turn_decision",
                args={
                    "action": "ADVANCE_STAGE",
                    "answer_quality": "EXCELLENT",
                    "evidence_quote": "tối ưu PostgreSQL và Docker containerization",
                },
            )
            frame0 = SimpleNamespace(
                usage_metadata=_usage(4200, 350, 45, 0, 50),
                tool_call=SimpleNamespace(function_calls=[tool_call]),
                server_content=None,
            )

            async def _recv0():
                yield frame0

            sess.receive = _recv0
        else:
            audio_part = SimpleNamespace(inline_data=SimpleNamespace(data=b"\x00" * 4800))
            frame1 = SimpleNamespace(
                usage_metadata=_usage(1600, 0, 220, 190, 40),
                tool_call=None,
                server_content=SimpleNamespace(
                    model_turn=SimpleNamespace(parts=[audio_part]),
                    output_transcription=SimpleNamespace(text="Hãy giải thích về JVM trong Java."),
                    interim_input_transcription=None,
                    input_transcription=None,
                    interrupted=False,
                    turn_complete=True,
                ),
            )

            async def _recv1():
                yield frame1

            sess.receive = _recv1

        sessions.append(sess)
        return sess

    provider = LiveS2SProvider(live_session_factory=_factory)
    events: list[VoiceEvent] = []

    async def _on_event(ev: VoiceEvent):
        events.append(ev)

    provider._on_event = _on_event
    provider._gemini = _factory(sid, {}, True, "vi", InterviewStage.CV_VERIFICATION)
    provider._usage_tracker = LiveSessionUsageAccumulator(session_id=sid, model_id="gemini-3.8-live")
    provider.current_state = InterviewStage.CV_VERIFICATION
    provider._last_candidate_answer = "Em phụ trách tối ưu PostgreSQL và Docker containerization cho hệ thống."
    provider.context_manager = InterviewContextManager(
        session_id=sid,
        snapshot_data={
            "job": {"title": "Backend Engineer", "level": "JUNIOR", "required_skills": ["Java"]},
            "cv": {"projects": [{"name": "ShopAPI", "description": "Ecommerce backend"}]},
        },
        has_cv=True,
        initial_state=InterviewStage.CV_VERIFICATION,
        cv_questions_target=1,
    )

    with patch("app.services.usage_tracker.dispatch_usage_async", side_effect=dispatched.append):
        await provider._gemini_to_candidate_loop()

    assert len(sessions) == 2
    assert provider._gemini is sessions[1]
    assert provider.current_state == InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    assert len(dispatched) == 2

    # Entry 0: pre-handoff tool call from WS #1 (flagged isHandoffFlush so turnCount is NOT inflated)
    assert dispatched[0]["isHandoffFlush"] is True
    assert dispatched[0]["inputTokens"] == 4200
    assert dispatched[0]["audioInputTokens"] == 350
    assert dispatched[0]["sessionRef"] == f"{sid}:h1"

    # Entry 1: spoken response from fresh WS #2 (audioInputTokens reset to 0!)
    assert dispatched[1].get("isHandoffFlush") is not True
    assert dispatched[1]["inputTokens"] == 1600
    assert dispatched[1]["audioInputTokens"] == 0
    assert dispatched[1]["audioOutputTokens"] == 190
    assert dispatched[1]["sessionRef"] == f"{sid}:t1"
    assert any(e.type == VoiceEventType.AI_RESPONSE_COMPLETED for e in events)


@pytest.mark.asyncio
async def test_handoff_kickoff_tool_call_is_suppressed_and_preserves_problem_solving_q1():
    """Verify a spurious propose_turn_decision from the fresh handoff WS before candidate replies does NOT skip Problem Solving Q1."""
    from types import SimpleNamespace

    sessions = []

    def _factory(session_id, snapshot_data, has_cv, language="vi", initial_state="INTRODUCTION", system_instruction=None):
        sess = MagicMock()
        sess._system_instruction = system_instruction
        sess.__aenter__ = AsyncMock(return_value=sess)
        sess.__aexit__ = AsyncMock(return_value=False)
        sess.send_text = AsyncMock()
        sess.send_tool_response = AsyncMock()
        sess.update_system_instruction = AsyncMock()
        sessions.append(sess)
        return sess

    provider = LiveS2SProvider(live_session_factory=_factory)
    provider._gemini = _factory("s1", {}, False, "vi", InterviewStage.TECHNICAL_SKILL_ASSESSMENT)
    provider.current_state = InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    provider.context_manager = InterviewContextManager(
        session_id=str(uuid4()),
        snapshot_data={"job": {"title": "Intern Backend Developer", "level": "INTERN", "required_skills": ["System Design"]}},
        has_cv=False,
        initial_state=InterviewStage.TECHNICAL_SKILL_ASSESSMENT,
        main_questions_per_skill=1,
    )

    # 1. Turn 28 completes System Design -> Handoff to PROBLEM_SOLVING Question 1
    provider._awaiting_decision_turn = 28
    provider._last_candidate_answer = "Tôi không biết."
    call_28 = SimpleNamespace(
        id="call_28",
        name="propose_turn_decision",
        args={"action": "UNABLE_TO_ANSWER", "answer_quality": "POOR", "evidence_quote": ""},
    )
    await provider._handle_propose_turn_decision(call_28)
    # Force advance if Q1 offered follow-up (simulate end of technical skill)
    if provider.current_state == InterviewStage.TECHNICAL_SKILL_ASSESSMENT:
        provider._awaiting_decision_turn = 28
        call_28b = SimpleNamespace(
            id="call_28b",
            name="propose_turn_decision",
            args={"action": "UNABLE_TO_ANSWER", "answer_quality": "POOR", "evidence_quote": ""},
        )
        await provider._handle_propose_turn_decision(call_28b)

    assert provider.current_state == InterviewStage.PROBLEM_SOLVING
    assert provider.context_manager.problem_solving_question_index == 1
    assert provider._handoff_pending_directive
    assert len(sessions) == 2
    fresh_ws = sessions[1]

    # 2. Spurious propose_turn_decision on the fresh handoff WS BEFORE candidate replies
    spurious_call = SimpleNamespace(
        id="call_spurious_handoff",
        name="propose_turn_decision",
        args={"action": "UNABLE_TO_ANSWER", "answer_quality": "POOR", "evidence_quote": ""},
    )
    await provider._handle_propose_turn_decision(spurious_call)

    # Problem Solving Q1 MUST still be 1 (NOT jumped to 2!) and fresh_ws receives HANDOFF_PROCEED
    assert provider.current_state == InterviewStage.PROBLEM_SOLVING
    assert provider.context_manager.problem_solving_question_index == 1
    assert fresh_ws.send_tool_response.await_count == 1
    resp = fresh_ws.send_tool_response.call_args[1]["function_responses"][0].response
    assert resp["action"] == "HANDOFF_PROCEED"

    # 3. Now candidate actually replies to Problem Solving Q1 -> advances cleanly to Q2 (NOT CLOSING!)
    provider._awaiting_decision_turn = 29
    provider._handoff_pending_directive = ""
    provider._last_candidate_answer = "Tôi không biết."
    call_29 = SimpleNamespace(
        id="call_29",
        name="propose_turn_decision",
        args={"action": "UNABLE_TO_ANSWER", "answer_quality": "POOR", "evidence_quote": ""},
    )
    await provider._handle_propose_turn_decision(call_29)
    assert provider.current_state == InterviewStage.PROBLEM_SOLVING
    assert provider.context_manager.problem_solving_question_index == 2

