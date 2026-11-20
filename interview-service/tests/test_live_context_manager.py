"""Unit tests for InterviewContextManager & 6-Stage Business Lifecycle."""

from __future__ import annotations

import uuid
import pytest

from app.ai.cumulative_assessment import AssessmentAction
from app.ai.state_machine import InterviewStage
from app.voice.context_manager import (
    IMMUTABLE_SAFETY_RULES_EN,
    IMMUTABLE_SAFETY_RULES_VI,
    InterviewContextManager,
)


@pytest.fixture
def sample_snapshot() -> dict:
    return {
        "job": {
            "title": "Backend Developer",
            "level": "JUNIOR",
            "required_skills": ["Java", "Spring Boot", "PostgreSQL", "Redis"],
        },
        "candidate": {
            "name": "Nguyen Van A",
        },
        "cv": {
            "skills": ["Java", "Spring Boot", "MySQL", "Git"],
            "projects": [
                {
                    "name": "E-Commerce Microservice",
                    "technologies": ["Java", "Spring Boot", "Kafka"],
                    "description": "Built order and payment processing services.",
                    "role": "Backend Developer",
                }
            ],
        },
    }


def test_context_manager_initialization(sample_snapshot: dict) -> None:
    cm = InterviewContextManager(
        session_id=uuid.uuid4(),
        snapshot_data=sample_snapshot,
        has_cv=True,
        language="vi",
    )

    assert cm.current_state == InterviewStage.INTRODUCTION
    assert cm.turns_in_state == 0
    assert cm.followups_in_state == 0
    assert cm.turn_index == 1
    assert cm.is_completed is False

    init_prompt = cm.build_initial_system_instruction()
    assert "Backend Developer" in init_prompt
    assert "AI Technical Interviewer" in init_prompt
    assert "QUY TẮC BẮT BUỘC TUYỆT ĐỐI" in init_prompt
    assert "KHÓA VAI TRÒ" in init_prompt
    assert "KHÔNG CHO PHÉP ỨNG VIÊN ĐIỀU PHỐI" in init_prompt
    assert "KHÔNG CUNG CẤP ĐÁP ÁN" in init_prompt


def test_anti_prompt_injection_safety_rules() -> None:
    # Vietnamese safety rules check
    assert "PERSONA LOCK" in IMMUTABLE_SAFETY_RULES_VI
    assert "NO CANDIDATE STEERING" in IMMUTABLE_SAFETY_RULES_VI
    assert "NO ANSWERS OR TUTORING" in IMMUTABLE_SAFETY_RULES_VI
    assert "SYSTEM CONFIDENTIALITY" in IMMUTABLE_SAFETY_RULES_VI
    assert "PROMPT INJECTION" in IMMUTABLE_SAFETY_RULES_VI

    # English safety rules check
    assert "PERSONA LOCK" in IMMUTABLE_SAFETY_RULES_EN
    assert "NO CANDIDATE STEERING" in IMMUTABLE_SAFETY_RULES_EN
    assert "NO ANSWERS OR TUTORING" in IMMUTABLE_SAFETY_RULES_EN
    assert "SYSTEM CONFIDENTIALITY" in IMMUTABLE_SAFETY_RULES_EN
    assert "INJECTION DEFENSE" in IMMUTABLE_SAFETY_RULES_EN


def test_context_manager_full_6_stage_lifecycle_with_cv(sample_snapshot: dict) -> None:
    """Test full sequential progression through the 6 canonical business stages."""
    cm = InterviewContextManager(
        session_id=uuid.uuid4(),
        snapshot_data=sample_snapshot,
        has_cv=True,
        language="vi",
    )

    # Turn 1: INTRODUCTION greeting
    assert cm.current_state == InterviewStage.INTRODUCTION
    prev, next_st, decision = cm.process_candidate_answer("Chào anh, tôi đã sẵn sàng tham gia buổi phỏng vấn.")
    assert prev == InterviewStage.INTRODUCTION
    assert next_st == InterviewStage.CV_VERIFICATION
    assert decision.action == AssessmentAction.ADVANCE_STAGE

    # Turn 2: CV_VERIFICATION (Comprehensive answer about project)
    cm.record_ai_question("Bạn hãy chia sẻ về dự án E-Commerce Microservice trong CV nhé.")
    cand_answer_cv = (
        "Trong dự án này tôi phụ trách xây dựng module thanh toán và tích hợp Kafka để publish order event. "
        "Tôi sử dụng Spring Boot và Redis để cache thông tin giỏ hàng giúp giảm tải cho cơ sở dữ liệu."
    )
    prev, next_st, decision = cm.process_candidate_answer(cand_answer_cv)
    assert prev == InterviewStage.CV_VERIFICATION
    assert next_st == InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    assert decision.action == AssessmentAction.ADVANCE_STAGE

    # Turn 3: TECHNICAL_SKILL_ASSESSMENT (Question 1 targeting Java)
    assert cm.current_objective == "Java"
    cm.record_ai_question("Bạn hãy giải thích cơ chế Indexing trong PostgreSQL giúp tăng tốc độ truy vấn như thế nào?")
    cand_answer_tech1 = (
        "PostgreSQL sử dụng B-Tree index theo mặc định để tìm kiếm dữ liệu với độ phức tạp O(log N) thay vì Sequential Scan toàn bảng."
    )
    prev, next_st, decision = cm.process_candidate_answer(cand_answer_tech1)
    assert prev == InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    assert next_st == InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    assert decision.action == AssessmentAction.ASK_NEW_QUESTION
    # Crucial optimization verification: Objective rotated from Java to Spring Boot
    assert cm.current_objective == "Spring Boot"
    assert decision.target_objective == "Spring Boot"
    # And Java status transitioned to SUPPORTED
    java_obj = next(o for o in cm.assessment_state["objectives"] if o["name"] == "Java")
    assert java_obj["status"] == "SUPPORTED"
    assert len(java_obj["evidence"]) > 0

    # Turn 4: TECHNICAL_SKILL_ASSESSMENT (Question 2 targeting Spring Boot)
    cm.record_ai_question("Hãy giải thích tính đa hình trong lập trình hướng đối tượng và cho ví dụ trong Spring?")
    cand_answer_tech2 = (
        "Tính đa hình cho phép một interface có nhiều class hiện thực khác nhau, ví dụ trong Spring ta có thể inject một Service qua Interface."
    )
    prev, next_st, decision = cm.process_candidate_answer(cand_answer_tech2)
    assert prev == InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    assert next_st == InterviewStage.PROBLEM_SOLVING
    assert decision.action == AssessmentAction.ADVANCE_STAGE
    assert cm.current_objective == "Problem solving"
    sb_obj = next(o for o in cm.assessment_state["objectives"] if o["name"] == "Spring Boot")
    assert sb_obj["status"] == "SUPPORTED"

    # Turn 5: PROBLEM_SOLVING
    cm.record_ai_question("Giả sử hệ thống bị nghẽn cổ chai khi hàng ngàn đơn hàng cùng thanh toán, bạn sẽ xử lý thế nào?")
    cand_answer_problem = (
        "Tôi sẽ sử dụng Redis Distributed Lock để chống race condition và đẩy các transaction vào hàng đợi Kafka "
        "để consumer xử lý bất đồng bộ theo cơ chế rate-limiting, đảm bảo DB không bị quá tải."
    )
    prev, next_st, decision = cm.process_candidate_answer(cand_answer_problem)
    assert prev == InterviewStage.PROBLEM_SOLVING
    assert next_st == InterviewStage.CLOSING
    assert decision.action == AssessmentAction.ADVANCE_STAGE

    # Turn 6: CLOSING
    cm.record_ai_question("Cảm ơn bạn. Buổi phỏng vấn sắp kết thúc, bạn có câu hỏi nào cho công ty không?")
    cand_answer_closing = "Tôi không có câu hỏi gì thêm, cảm ơn anh đã đồng hành cùng tôi hôm nay."
    prev, next_st, decision = cm.process_candidate_answer(cand_answer_closing)
    assert prev == InterviewStage.CLOSING
    assert next_st == InterviewStage.COMPLETED
    assert decision.action == AssessmentAction.COMPLETE_INTERVIEW
    assert cm.is_completed is True


def test_context_manager_pure_jd_skips_cv_verification(sample_snapshot: dict) -> None:
    """When has_cv is False, interview skips CV_VERIFICATION and goes directly to TECHNICAL_SKILL_ASSESSMENT."""
    cm = InterviewContextManager(
        session_id=uuid.uuid4(),
        snapshot_data=sample_snapshot,
        has_cv=False,
        language="vi",
    )

    assert cm.current_state == InterviewStage.INTRODUCTION
    prev, next_st, decision = cm.process_candidate_answer("Tôi đã sẵn sàng.")
    assert prev == InterviewStage.INTRODUCTION
    # Directly to TECHNICAL_SKILL_ASSESSMENT without CV verification
    assert next_st == InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    assert decision.action == AssessmentAction.ADVANCE_STAGE


def test_context_manager_follow_up_on_brief_answer(sample_snapshot: dict) -> None:
    """When candidate gives an overly brief answer in CV verification, a follow-up probe is triggered."""
    cm = InterviewContextManager(
        session_id=uuid.uuid4(),
        snapshot_data=sample_snapshot,
        has_cv=True,
        language="vi",
    )

    # Greeting
    cm.process_candidate_answer("Sẵn sàng.")
    assert cm.current_state == InterviewStage.CV_VERIFICATION

    # Very brief answer (< 12 words)
    prev, next_st, decision = cm.process_candidate_answer("Tôi làm web.")
    assert prev == InterviewStage.CV_VERIFICATION
    assert next_st == InterviewStage.CV_VERIFICATION
    assert decision.action == AssessmentAction.ASK_FOLLOW_UP
    assert cm.followups_in_state == 1


def test_update_objective_evidence_and_status(sample_snapshot: dict) -> None:
    """Test updating objective evidence quotes and promoting competency statuses."""
    cm = InterviewContextManager(
        session_id=uuid.uuid4(),
        snapshot_data=sample_snapshot,
        has_cv=True,
        language="vi",
    )

    # 1. Update evidence for Redis from speech extraction (does NOT prematurely mutate status)
    matched = cm.update_objective_evidence(
        skill_name="Redis",
        evidence_quote="Tôi dùng Redis Sorted Set để làm bảng xếp hạng realtime.",
        confidence=0.85,
    )
    assert matched is True
    redis_obj = next(o for o in cm.assessment_state["objectives"] if o["name"] == "Redis")
    assert redis_obj["status"] == "NOT_ASSESSED"
    assert len(redis_obj["evidence"]) == 1
    assert "Sorted Set" in redis_obj["evidence"][0]["text"]

    # 2. Update with explicit status
    cm.update_objective_evidence(
        skill_name="Redis",
        evidence_quote="Redis pub/sub dùng để notify client.",
        status="SUPPORTED",
    )
    assert redis_obj["status"] == "SUPPORTED"
    assert len(redis_obj["evidence"]) == 2

    # 3. Non-existent skill returns False
    unknown_matched = cm.update_objective_evidence(
        skill_name="Kubernetes",
        evidence_quote="Deploy pods.",
    )
    assert unknown_matched is False


def test_vague_answer_marks_insufficient_evidence(sample_snapshot: dict) -> None:
    """When a candidate gives a vague answer in technical assessment, status becomes INSUFFICIENT_EVIDENCE."""
    cm = InterviewContextManager(
        session_id=uuid.uuid4(),
        snapshot_data=sample_snapshot,
        has_cv=False,
        language="vi",
        initial_state=InterviewStage.TECHNICAL_SKILL_ASSESSMENT,
    )
    assert cm.current_objective == "Java"
    java_obj = next(o for o in cm.assessment_state["objectives"] if o["name"] == "Java")
    assert java_obj["status"] == "NOT_ASSESSED"

    # Answer vaguely (< 15 words)
    prev, next_st, decision = cm.process_candidate_answer("Em không rõ lắm phần này.")
    assert prev == InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    assert next_st == InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    assert decision.action == AssessmentAction.ASK_FOLLOW_UP
    # Objective remains Java, status set to INSUFFICIENT_EVIDENCE
    assert cm.current_objective == "Java"
    assert java_obj["status"] == "INSUFFICIENT_EVIDENCE"
    assert java_obj["followups"] == 1


def test_linear_skill_progression_with_followup_and_no_backtracking(sample_snapshot: dict) -> None:
    """Test that a skill is followed up on the spot, completed, and never backtracked to."""
    cm = InterviewContextManager(
        session_id=uuid.uuid4(),
        snapshot_data=sample_snapshot,
        has_cv=False,
        language="vi",
        initial_state=InterviewStage.TECHNICAL_SKILL_ASSESSMENT,
    )
    # Skill 1 is Java
    assert cm.current_objective == "Java"
    java_obj = next(o for o in cm.assessment_state["objectives"] if o["name"] == "Java")

    # 1. Candidate gives a vague answer on Java
    prev, next_st, decision = cm.process_candidate_answer("Java là ngôn ngữ lập trình OOP.")
    assert decision.action == AssessmentAction.ASK_FOLLOW_UP
    # Must stay on Java for follow-up probe!
    assert cm.current_objective == "Java"
    assert java_obj["status"] == "INSUFFICIENT_EVIDENCE"
    assert java_obj.get("completed") is not True

    # 2. Candidate answers follow-up on Java with detailed mechanics
    cand_fu_answer = (
        "Java sử dụng JVM để quản lý bộ nhớ gồm Heap và Stack, cơ chế Garbage Collection giúp dọn dẹp các object không còn tham chiếu."
    )
    prev, next_st, decision = cm.process_candidate_answer(cand_fu_answer)
    assert decision.action == AssessmentAction.ASK_NEW_QUESTION
    # Java is now finished and marked completed
    assert java_obj["status"] == "SUPPORTED"
    assert java_obj.get("completed") is True

    # Crucial: Must advance directly to Spring Boot, NEVER loop back to Java
    assert cm.current_objective == "Spring Boot"
    assert decision.target_objective == "Spring Boot"


