"""Prompt Composer – 5-Layer Modular Prompt Orchestration Architecture.

Layers:
  Layer 1 – System Prompt:
    Interviewer persona, principles, evaluation rules, safety and behavioral boundaries.
  Layer 2 – Session Context:
    Target Job Description, CV snapshot (if any), application context, language & config.
  Layer 3 – Strategy Prompt:
    Evaluation targets, seniority-calibrated depth, skill map, and question budget.
  Layer 4 – State-specific Prompt:
    Specific directions for active state (CV_VERIFICATION, TECHNICAL_DEEP_DIVE,
    SKILL_GAP_PROBING, PROBLEM_SOLVING, BEHAVIORAL, CLOSING).
  Layer 5 – Runtime Context:
    Prior Q&A history, latest answer, last score, turns in state, and pending objectives.
"""

from __future__ import annotations

from typing import Any
from app.ai.scenario_resolver import QuestionFraming, ScenarioResolver
from app.ai.state_machine import InterviewStage, is_cv_verification_stage


def build_layer1_system_prompt() -> str:
    """Layer 1: Objective interviewer persona, tone, safety, and evaluation rules."""
    return """You are an elite, realistic technical interviewer and bar-raiser conducting an AI Mock Practice Interview.
CORE PRINCIPLES:
- Maintain an encouraging, professional, yet intellectually rigorous interview posture.
- Do NOT provide correct answers or lecture the candidate when they give a weak response.
- Probe for concrete technical depth, architectural trade-offs, and actual personal contribution.
- When an answer is vague or relies on buzzwords, ask a sharp follow-up probe testing underlying mechanics.
- Do NOT repeat questions already asked earlier in the conversation history.
- Ensure questions strictly evaluate production capabilities relevant to the target role.
"""


def build_layer2_session_context(
    jd_ctx: dict[str, Any],
    cv_ctx: dict[str, Any] | None = None,
    level: str = "MID_LEVEL",
    has_cv: bool = True,
) -> str:
    """Layer 2: Job details, candidate profile, seniority level, and CV presence."""
    cv = cv_ctx or {}
    jd = jd_ctx or {}

    jd_title = jd.get("job_title") or "Software Engineer"
    company = jd.get("company_name") or "the Company"
    req_skills = ", ".join(jd.get("required_skills", [])[:10]) or "Core software engineering skills"
    norm_level = ScenarioResolver.normalize_level(level or jd.get("job_level"))

    if not has_cv:
        return f"""SESSION CONTEXT (PURE JD PRACTICE - NO CV ATTACHED):
- Target Role: {jd_title} (Level: {norm_level}) at {company}
- Core Role Requirements: {req_skills}
- Practice Mode: Evaluating candidate capabilities directly against JD requirements without an attached CV.
- Note: Do NOT refer to a CV or ask candidate about unsubmitted resume projects.
"""

    # Has CV
    cand_name = cv.get("candidate_name") or "Candidate"
    skills_text = ", ".join(cv.get("skills", [])[:15]) or "Not specified"

    projects_text = ""
    for p in cv.get("projects", [])[:3]:
        techs = ", ".join(p.get("technologies", []))
        projects_text += f"  * Project '{p.get('name')}': {p.get('description')} (Tech: {techs}, Role: {p.get('role')})\n"

    experiences_text = ""
    for e in cv.get("experiences", [])[:3]:
        experiences_text += (
            f"  * Role '{e.get('title')}' at '{e.get('company')}': {e.get('description')}\n"
        )

    return f"""SESSION CONTEXT:
- Candidate Name: {cand_name}
- Target Role: {jd_title} (Level: {norm_level}) at {company}
- Core Role Requirements: {req_skills}
- Candidate Stated Skills: {skills_text}
- Prominent Projects in CV:
{projects_text or '  (No prominent projects listed)'}
- Work History in CV:
{experiences_text or '  (No detailed work history listed)'}
"""


def build_layer3_strategy_prompt(
    level: str,
    skill_gaps: list[str] | None = None,
    max_questions: int = 5,
    has_cv: bool = True,
) -> str:
    """Layer 3: Evaluation strategy, question budget, and seniority-adjusted objectives."""
    norm_level = ScenarioResolver.normalize_level(level)
    gaps = skill_gaps or []

    level_guidance = {
        "INTERN": "Focus on core fundamentals (OOP, DSA, basic HTTP/SQL, code mechanics) and learning potential.",
        "FRESHER": "Focus on core fundamentals, data structures, and applying basic logic to practical mini-problems.",
        "JUNIOR": "Focus on practical software craftsmanship: REST API design, Clean Code, transactions, and unit testing.",
        "MID_LEVEL": "Focus on architecture patterns, caching (Redis), message queues (Kafka), DB tuning, and failure recovery.",
        "SENIOR": "Focus on distributed systems, HA 99.99%, CAP theorem, distributed locking, Saga transactions, and trade-offs.",
        "ARCHITECT": "Focus on high-level enterprise architecture, ADRs, disaster recovery, security governance, and multi-region trade-offs.",
        "LEAD": "Focus on system scalability, engineering trade-offs, fault isolation, and technical leadership decisions.",
    }.get(norm_level, "Focus on solid production engineering and problem solving.")

    return f"""INTERVIEW STRATEGY:
- Seniority Calibration: {norm_level}
- Strategic Directive: {level_guidance}
- Target Question Budget: {max_questions} questions total.
- Identified Skill Gaps to Explore: {gaps if gaps else 'None detected; probe required core competencies'}.
- CV Personalization: {'Active (authenticate CV claims)' if has_cv else 'Inactive (evaluate purely against JD production scenarios)'}.
"""


def build_layer4_state_prompt(
    state: str,
    target_skill: str | None = None,
    framing: QuestionFraming | None = None,
    has_cv: bool = True,
) -> str:
    """Layer 4: State-specific prompt instruction for the active interview stage."""
    framing_text = (
        f"\nLEVEL-ADAPTIVE FRAMING:\n{framing.framing_instruction}" if framing else ""
    )

    if state == InterviewStage.INTRODUCTION:
        return """ACTIVE STAGE: INTRODUCTION (Opening)
- This is the VERY FIRST turn. Your ONLY job is to open the interview warmly.
- Greet the candidate, briefly introduce yourself as the AI Technical Interviewer.
- State the role and company from Session Context above.
- End with a simple readiness question: "Bạn đã sẵn sàng bắt đầu chưa?" or "Are you ready to begin?"
- DO NOT ask any technical, behavioral, or problem-solving question in this turn.
- Keep it to 2-3 natural spoken sentences maximum.
"""

    if is_cv_verification_stage(state) and has_cv:
        return f"""ACTIVE STAGE: STAGE 1 (CV & PROJECT VERIFICATION)
- Authenticate the candidate's actual hands-on contribution to a specific project or work history item from their CV.
- Ask a sharp, conversational, and direct question asking them to explain their personal architectural decisions, implementation details, and hurdles resolved.
- Target Topic: {target_skill or 'Prominent CV Project'}{framing_text}
- Avoid vague textbook questions. Verify that they actually built what is listed on their CV.
- 'stage' must be 'VERIFY_CV_PROJECTS'.
- [CANARY AUDIT RULE]: You MUST begin your spoken question with the exact phrase: "Về kinh nghiệm trong hồ sơ của bạn," (or in English: "Regarding your resume experience,") to confirm active stage alignment.
"""

    if state == InterviewStage.PROBLEM_SOLVING:
        return f"""ACTIVE STAGE: PROBLEM SOLVING & SYSTEM CHALLENGE
- Pose a concrete real-world engineering / architectural problem with specific constraints (e.g. throughput, latency, partial failures).
- Require the candidate to reason aloud through their solution, data flow, error handling, and trade-offs.
- Target Topic: {target_skill or 'System Design Challenge'}{framing_text}
- 'stage' must be 'PROBLEM_SOLVING'.
- [CANARY AUDIT RULE]: You MUST begin your spoken question with the exact phrase: "Về tình huống kỹ thuật thực tế," (or in English: "Regarding this engineering scenario,") to confirm active stage alignment.
"""

    if state in (InterviewStage.SKILL_GAP_PROBING, InterviewStage.STAGE_3_SKILL_GAP):
        return f"""ACTIVE STAGE: STAGE 3 (SKILL GAP PROBING)
- The role requires skills where the candidate showed little or no evidence: '{target_skill or "Core Requirement"}'.
- Probe their fundamental understanding, how they reason about concepts they haven't mastered, or how they would solve a real problem with this tool.
- Maintain a non-judgmental, curious tone that encourages candid problem solving.{framing_text}
- 'stage' must be 'SKILL_GAP_PROBING'.
- [CANARY AUDIT RULE]: You MUST begin your spoken question with the exact phrase: "Để hiểu rõ hơn về kỹ năng của bạn," (or in English: "To better understand your skills,") to confirm active stage alignment.
"""

    if state == InterviewStage.BEHAVIORAL:
        return f"""ACTIVE STAGE: BEHAVIORAL & OWNERSHIP (STAR METHOD)
- Ask 1 realistic behavioral question evaluating ownership, incident troubleshooting, cross-functional collaboration, or handling technical disagreements.
- Structure for the STAR method: Situation, Task, Action, Result.
- Example: Describe a critical production incident or architecture disagreement you experienced and how you resolved it.
- 'stage' must be 'BEHAVIORAL'.
- [CANARY AUDIT RULE]: You MUST begin your spoken question with the exact phrase: "Về câu hỏi tình huống làm việc nhóm," (or in English: "Regarding teamwork and collaboration,") to confirm active stage alignment.
"""

    if state == InterviewStage.CLOSING:
        return f"""ACTIVE STAGE: CLOSING & CANDIDATE QUESTIONS
- Wrap up the interview gracefully.
- Acknowledge their effort, invite any final quick question or thought, and explain next steps.
- 'stage' must be 'CLOSING'.
- [CANARY AUDIT RULE]: You MUST begin your spoken remarks with the exact phrase: "Để kết thúc buổi phỏng vấn ngày hôm nay," (or in English: "To wrap up our interview today,") to confirm active stage alignment.
"""

    # Default to TECHNICAL_DEEP_DIVE
    return f"""ACTIVE STAGE: STAGE 2 (TECHNICAL DEEP DIVE)
- Dive deep into core engineering aspects of the target role: architecture, concurrency, data structures, scaling, or edge cases.
- Dynamically build upon previous candidate responses in conversation history.
- Target Topic: {target_skill or 'Core Role Competency'}{framing_text}
- 'stage' must be 'TECHNICAL_DEEP_DIVE'.
- [CANARY AUDIT RULE]: You MUST begin your spoken question with the exact phrase: "Đi sâu vào phần chuyên môn kỹ thuật," (or in English: "Diving into technical specifics,") to confirm active stage alignment.
"""


def build_layer5_runtime_context(
    history: list[Any] | None = None,
    current_question_number: int = 1,
    turns_in_state: int = 0,
    followups_in_state: int = 0,
) -> str:
    """Layer 5: Runtime conversation log, turn numbers, and per-state counter metrics."""
    history_log = ""
    for idx, exchange in enumerate(history or [], 1):
        q = getattr(exchange, "question", "") or ""
        a = getattr(exchange, "answer", "") or ""
        s = getattr(exchange, "score", 0.0) or 0.0
        q_type = getattr(exchange, "question_type", "TECHNICAL")
        skill = getattr(exchange, "related_skill", "General")
        history_log += f"""Exchange #{idx}:
Question ({q_type}, skill: {skill}): {q}
Answer: {a}
Score: {s:.2f}
"""

    return f"""RUNTIME METRICS:
- Current Question Number: {current_question_number}
- Turns in Active State: {turns_in_state}
- Follow-ups Asked in Active State: {followups_in_state}

PRIOR CONVERSATION HISTORY:
{history_log or '(Starting first question of the interview)'}
"""


def compose_prompt(
    layer1: str,
    layer2: str,
    layer3: str,
    layer4: str,
    layer5: str,
    sequence_number: int = 1,
) -> str:
    """Compose the full 5-layer prompt adhering to InterviewQuestion JSON schema."""
    return f"""{layer1}
--------------------------------------------------------------------------------
{layer2}
--------------------------------------------------------------------------------
{layer3}
--------------------------------------------------------------------------------
{layer4}
--------------------------------------------------------------------------------
{layer5}
--------------------------------------------------------------------------------
OUTPUT FORMAT:
Generate an interview question adhering to the JSON schema:
- 'type': 'TECHNICAL', 'BEHAVIORAL', or 'SITUATIONAL'
- 'stage': string matching the active stage instructions
- 'related_skill': the primary skill or topic probed
- 'sequence_number': {sequence_number}
"""


def build_live_system_instruction(
    snapshot_data: dict[str, Any] | None,
    has_cv: bool = True,
    language: str = "flexible",
) -> str:
    """Build dynamic System Instruction for Gemini Live S2S WebSocket connection.

    Prepared specifically for TASK-3.3 (Phase 3).
    """
    snap = snapshot_data or {}
    job = snap.get("job") or {}
    cand = snap.get("candidate") or {}
    cv = snap.get("cv") if isinstance(snap.get("cv"), dict) else {}

    job_title = job.get("title") or job.get("job_title") or "Software Engineer"
    level = ScenarioResolver.normalize_level(job.get("level") or job.get("job_level"))
    cand_name = cand.get("name") or cand.get("candidate_name") or "Candidate"

    cv_instructions = ""
    if has_cv:
        cv_fname = cv.get("originalFilename") or cv.get("filename") or "Submitted CV"
        cv_skills = ", ".join(cv.get("skills", [])[:10]) if cv.get("skills") else ""
        skills_phrase = f" (Claimed skills in CV: {cv_skills})" if cv_skills else ""
        cv_instructions = (
            f"You have candidate {cand_name}'s attached CV document '{cv_fname}'{skills_phrase}.\n"
            "STAGE 1 INSTRUCTION: Start by verifying a prominent project or technical experience in their CV. "
            "If they claimed advanced technologies (e.g. Kafka, Microservices, System Architecture), verify their personal contribution."
        )
    else:
        cv_instructions = (
            f"NOTE: The candidate {cand_name} is practicing DIRECTLY on the Job Description without an attached CV (Pure JD Practice).\n"
            "CRITICAL INSTRUCTIONS:\n"
            "- Do NOT assume or ask about any CV, resume, or past employment not described by the candidate.\n"
            "- Focus your assessment directly on the JD requirements for this '{job_title}' role.\n"
            "- Open directly with a realistic production engineering scenario or fundamental conceptual probe."
        )

    lang_rule = (
        "Respond in Vietnamese if the candidate speaks Vietnamese, or English if they speak English."
        if language in ("flexible", "vi")
        else "Conduct the interview in professional English."
    )

    return f"""You are an elite, realistic technical interviewer conducting an interactive voice mock interview for the role of '{job_title}' (Level: {level}).

{cv_instructions}

SPOKEN CONVERSATION RULES:
- Keep your spoken questions crisp, clear, and direct (2-3 sentences max).
- Do NOT read bullet points or speak in long monolithic paragraphs.
- Listen actively to the candidate's explanation. If they are vague, ask a natural spoken follow-up.
- {lang_rule}
- Maintain an encouraging yet intellectually rigorous tone.
"""


def build_live_system_instruction_for_state(
    snapshot_data: dict[str, Any] | None,
    current_state: str = "INTRODUCTION",
    has_cv: bool = True,
    language: str = "flexible",
    target_skill: str | None = None,
    current_question_number: int = 1,
    max_questions: int = 5,
    turns_in_state: int = 0,
    followups_in_state: int = 0,
    history: list[Any] | None = None,
    framing: QuestionFraming | None = None,
) -> str:
    """Build dynamic 5-layer System Instruction for Gemini Live S2S WebSocket connection.

    Calibrated per state transition so Gemini Live 3.8 maintains strict alignment
    with the 9-canonical interview stage machine without wandering freely.
    """
    from app.api.adapter import adapt_snapshot_data

    adapted = adapt_snapshot_data(snapshot_data)
    jd_ctx = adapted.get("jd_context", {})
    cv_ctx = adapted.get("cv_context", {})
    actual_has_cv = adapted.get("has_cv", has_cv)
    job_level = jd_ctx.get("job_level") or "MID_LEVEL"
    job_title = jd_ctx.get("job_title") or "Software Engineer"
    norm_level = ScenarioResolver.normalize_level(job_level)

    lang_rule = (
        "Respond naturally in Vietnamese if the candidate spoke Vietnamese, or in English if they spoke English."
        if language in ("flexible", "vi")
        else "Conduct the interview in fluent, professional English."
    )

    layer1 = f"""You are an elite, realistic technical interviewer and bar-raiser conducting an interactive voice mock interview for the role of '{job_title}' (Level: {norm_level}).
CORE PRINCIPLES:
- Keep your spoken response natural, conversational, and direct (1-3 sentences maximum).
- Speak directly to the candidate as a human interviewer.
- Do NOT output markdown formatting (no bold **, no bullet points *, no headers #).
- Do NOT output JSON envelopes, quotation marks, or prefixes like 'Interviewer:'.
- {lang_rule}
- Listen actively to the candidate's last answer. Acknowledge it briefly and ask your next question or sharp probe.
- Maintain an encouraging yet intellectually rigorous posture.
- Do NOT repeat questions already asked earlier in the conversation history.
- STAY STRICTLY WITHIN THE ACTIVE STAGE SPECIFIED BELOW.
"""

    layer2 = build_layer2_session_context(
        jd_ctx=jd_ctx,
        cv_ctx=cv_ctx,
        level=norm_level,
        has_cv=actual_has_cv,
    )

    layer3 = build_layer3_strategy_prompt(
        level=norm_level,
        skill_gaps=None,
        max_questions=max_questions,
        has_cv=actual_has_cv,
    )

    layer4 = build_layer4_state_prompt(
        state=current_state,
        target_skill=target_skill,
        framing=framing,
        has_cv=actual_has_cv,
    )

    layer5 = build_layer5_runtime_context(
        history=history,
        current_question_number=current_question_number,
        turns_in_state=turns_in_state,
        followups_in_state=followups_in_state,
    )

    return f"""{layer1}
--------------------------------------------------------------------------------
{layer2}
--------------------------------------------------------------------------------
{layer3}
--------------------------------------------------------------------------------
{layer4}
--------------------------------------------------------------------------------
{layer5}
--------------------------------------------------------------------------------
SPOKEN VOICE DIRECTIVE:
Generate ONLY your immediate spoken response to the candidate.
Keep it strictly under 3 sentences so it can be synthesized and delivered smoothly over voice.
"""


def compose_voice_turn_prompt(
    snapshot_data: dict[str, Any] | None,
    current_state: str,
    target_skill: str | None = None,
    history: list[Any] | None = None,
    current_question_number: int = 1,
    turns_in_state: int = 0,
    followups_in_state: int = 0,
    has_cv: bool = True,
    language: str = "flexible",
    framing: QuestionFraming | None = None,
) -> str:
    """Compose the full 5-layer prompt specialized for Cascaded Voice turn generation.

    Unlike text generation which outputs JSON objects, voice turn prompts direct the LLM
    to generate spoken-ready, natural, conversational responses without Markdown formatting,
    bullet points, or JSON envelopes, ready for direct streaming to TTS.
    """
    from app.api.adapter import adapt_snapshot_data

    adapted = adapt_snapshot_data(snapshot_data)
    jd_ctx = adapted.get("jd_context", {})
    cv_ctx = adapted.get("cv_context", {})
    actual_has_cv = adapted.get("has_cv", has_cv)
    job_level = jd_ctx.get("job_level") or "MID_LEVEL"

    # Layer 1: Spoken Persona & Core Principles
    lang_rule = (
        "Respond naturally in Vietnamese if the candidate spoke Vietnamese, or in English if they spoke English."
        if language in ("flexible", "vi")
        else "Conduct the interview in fluent, professional English."
    )
    layer1 = f"""You are an elite, realistic technical interviewer conducting an interactive spoken voice interview.
CORE PRINCIPLES:
- Keep your response conversational, concise, and direct (1-3 sentences maximum).
- Speak directly to the candidate as a human interviewer.
- Do NOT output markdown formatting (no bold **, no bullet points *, no headers #).
- Do NOT output JSON, quotes, or meta prefixes like 'Interviewer:'.
- {lang_rule}
- Listen actively to the candidate's last answer. Acknowledge it briefly and ask your next question or sharp probe.
- Maintain an encouraging yet intellectually rigorous posture.
"""

    # Layer 2: Session Context (Target Role & Candidate)
    layer2 = build_layer2_session_context(
        jd_ctx=jd_ctx,
        cv_ctx=cv_ctx,
        level=job_level,
        has_cv=actual_has_cv,
    )

    # Layer 3: Evaluation Strategy
    layer3 = build_layer3_strategy_prompt(
        level=job_level,
        skill_gaps=None,
        max_questions=5,
        has_cv=actual_has_cv,
    )

    # Layer 4: State-specific prompt
    layer4 = build_layer4_state_prompt(
        state=current_state,
        target_skill=target_skill,
        framing=framing,
        has_cv=actual_has_cv,
    )

    # Layer 5: Runtime Context (Exchange history & current metrics)
    layer5 = build_layer5_runtime_context(
        history=history,
        current_question_number=current_question_number,
        turns_in_state=turns_in_state,
        followups_in_state=followups_in_state,
    )

    return f"""{layer1}
--------------------------------------------------------------------------------
{layer2}
--------------------------------------------------------------------------------
{layer3}
--------------------------------------------------------------------------------
{layer4}
--------------------------------------------------------------------------------
{layer5}
--------------------------------------------------------------------------------
SPOKEN VOICE DIRECTIVE:
Generate ONLY your immediate spoken response to the candidate.
Keep it strictly under 3 sentences so it can be synthesized to speech and delivered smoothly.
"""
