"""Scenario Resolver – Seniority-adaptive question framing and depth calibration.

Calibrates the framing, depth, and follow-up allowances for technical topics
based on candidate/job seniority level and CV claims:
- INTERN / FRESHER: Core mechanisms, fundamentals, and small practical scenarios.
  If the candidate explicitly claims an advanced topic in their CV (e.g. Microservices,
  Kafka), the resolver unlocks hands-on verification and follow-ups rather than censoring it.
- JUNIOR: Practical API implementation, clean code, transaction/indexing basics, unit tests.
- MID_LEVEL: Architecture patterns, caching (Redis), message queues (Kafka), DB optimization, resiliency.
- SENIOR / LEAD: Large-scale distributed systems, HA 99.99%, CAP/PACELC trade-offs, consensus/Saga, bottlenecks.
- ARCHITECT / MANAGER: Enterprise architecture, ADR decisions, disaster recovery, cost vs latency vs reliability.
"""

from __future__ import annotations

from typing import Any
from pydantic import BaseModel, Field


class QuestionFraming(BaseModel):
    """Calibrated question framing instruction for prompt builders."""

    topic: str
    level: str
    depth: str
    framing_instruction: str
    follow_up_allowed: bool = True
    context_note: str = ""


class ScenarioResolver:
    """Resolves appropriate technical question framing based on seniority level and CV evidence."""

    @staticmethod
    def normalize_level(level: str | None) -> str:
        """Normalize raw string into canonical seniority level."""
        if not level:
            return "MID_LEVEL"
        lvl = str(level).upper().strip().replace("-", "_").replace(" ", "_")
        if "INTERN" in lvl:
            return "INTERN"
        if "FRESH" in lvl:
            return "FRESHER"
        if "JUNIOR" in lvl:
            return "JUNIOR"
        if "ARCHITECT" in lvl or "PRINCIPAL" in lvl:
            return "ARCHITECT"
        if "LEAD" in lvl or "STAFF" in lvl or "MANAGER" in lvl:
            return "LEAD"
        if "SENIOR" in lvl:
            return "SENIOR"
        if "MID" in lvl:
            return "MID_LEVEL"
        return "MID_LEVEL"

    @classmethod
    def resolve_level(
        cls,
        level: str | None = None,
        exp_min: int | float | None = None,
        exp_max: int | float | None = None,
        title: str = "",
    ) -> str:
        """Resolve canonical seniority level using experience years, title keywords, and raw level."""
        if exp_min is not None or exp_max is not None:
            min_y = float(exp_min) if exp_min is not None else 0.0
            max_y = float(exp_max) if exp_max is not None else min_y
            t = (title or "").lower()

            title_level = None
            if "intern" in t or "thực tập" in t:
                title_level = "INTERN"
            elif "fresher" in t:
                title_level = "FRESHER"
            elif "junior" in t:
                title_level = "JUNIOR"
            elif "senior" in t:
                title_level = "SENIOR"
            elif "lead" in t or "trưởng nhóm" in t or "principal" in t:
                title_level = "LEAD"
            elif "architect" in t or "kiến trúc sư" in t:
                title_level = "ARCHITECT"
            elif "manager" in t or "quản lý" in t:
                title_level = "LEAD"
            elif "mid" in t or "middle" in t:
                title_level = "MID_LEVEL"

            if title_level:
                if not (min_y >= 4 and title_level in ("INTERN", "FRESHER")) and not (max_y <= 1 and title_level in ("SENIOR", "LEAD", "ARCHITECT")):
                    return title_level

            if min_y == 0 and max_y == 0:
                return title_level or "FRESHER"
            if max_y <= 1:
                return "FRESHER" if min_y == 0 else "JUNIOR"

            avg = (min_y + max_y) / 2.0
            if avg < 1.0:
                return "FRESHER"
            elif avg < 2.0:
                return "JUNIOR"
            elif avg < 4.5:
                return "MID_LEVEL"
            elif avg < 6.5:
                return "SENIOR"
            else:
                return "LEAD"

        return cls.normalize_level(level)

    @classmethod
    def resolve(
        cls,
        level: str | None,
        topic: str,
        has_cv_evidence: bool = False,
        is_jd_required: bool = True,
    ) -> QuestionFraming:
        """Resolve framing for a given topic, taking into account candidate level and CV claims.

        Rule: Never censor or ban a topic outright. If an Intern or Junior lists an advanced
        topic (like Kafka or Microservices) in their CV, verify their actual personal contribution
        and allow deep follow-up probing.
        """
        norm_level = cls.normalize_level(level)
        clean_topic = topic.strip() if topic else "Core Competency"

        # Case 1: Candidate explicitly lists the topic in their CV
        if has_cv_evidence:
            if norm_level in ("INTERN", "FRESHER"):
                return QuestionFraming(
                    topic=clean_topic,
                    level=norm_level,
                    depth="practical_verification",
                    framing_instruction=(
                        f"Candidate explicitly lists '{clean_topic}' in their CV/projects. "
                        f"Do NOT avoid or censor this topic. Ask how they personally configured "
                        f"and used '{clean_topic}' in their work or project, probe whether they executed the tasks "
                        f"themselves vs following boilerplate templates, and ask what practical challenge they solved."
                    ),
                    follow_up_allowed=True,
                    context_note="CV-claimed skill: probe authenticity and personal contribution.",
                )
            elif norm_level == "JUNIOR":
                return QuestionFraming(
                    topic=clean_topic,
                    level=norm_level,
                    depth="implementation_edge_cases",
                    framing_instruction=(
                        f"Candidate claimed hands-on experience with '{clean_topic}'. "
                        f"Probe execution specifics: how they applied standard operating procedures, "
                        f"how they debugged or corrected issues, and what edge cases or practical hurdles they encountered."
                    ),
                    follow_up_allowed=True,
                    context_note="Junior level with CV experience: evaluate clean execution and error handling.",
                )
            elif norm_level == "MID_LEVEL":
                return QuestionFraming(
                    topic=clean_topic,
                    level=norm_level,
                    depth="architecture_trade_offs",
                    framing_instruction=(
                        f"Candidate has proven background in '{clean_topic}'. "
                        f"Challenge their methodology choices: why they chose '{clean_topic}' over alternatives, "
                        f"how they handled execution hurdles, optimization, or quality control, "
                        f"and how their solution handled demanding production conditions."
                    ),
                    follow_up_allowed=True,
                    context_note="Mid-level with CV experience: probe methodology decisions and production readiness.",
                )
            else:  # SENIOR / LEAD / ARCHITECT
                return QuestionFraming(
                    topic=clean_topic,
                    level=norm_level,
                    depth="distributed_systems_and_resilience",
                    framing_instruction=(
                        f"Senior/Lead candidate with claimed expertise in '{clean_topic}'. "
                        f"Examine high availability (99.99% SLA), architectural decision records (ADRs), "
                        f"risk mitigation, strategic consistency, contingency planning, and cost vs quality vs speed trade-offs under demanding conditions."
                    ),
                    follow_up_allowed=True,
                    context_note="Senior/Architect with CV experience: probe high-complexity design and trade-offs.",
                )

        # Case 2: Pure JD requirement without specific CV evidence
        if norm_level in ("INTERN", "FRESHER"):
            return QuestionFraming(
                topic=clean_topic,
                level=norm_level,
                depth="concept_and_foundations",
                framing_instruction=(
                    f"Targeting '{clean_topic}' for an Intern/Fresher role. "
                    f"Focus on core mechanisms, foundational principles, standard logic, "
                    f"and ask them to reason through a small practical problem."
                ),
                follow_up_allowed=True,
                context_note="Foundational evaluation: focus on problem solving and learning potential.",
            )
        elif norm_level == "JUNIOR":
            return QuestionFraming(
                topic=clean_topic,
                level=norm_level,
                depth="practical_fundamentals",
                framing_instruction=(
                    f"Targeting '{clean_topic}' for a Junior role. "
                    f"Focus on practical execution, database transactions, basic indexing, "
                    f"input validation, and quality verification with '{clean_topic}'."
                ),
                follow_up_allowed=True,
                context_note="Junior level: evaluate practical craftsmanship and error handling.",
            )
        elif norm_level == "MID_LEVEL":
            return QuestionFraming(
                topic=clean_topic,
                level=norm_level,
                depth="production_architecture",
                framing_instruction=(
                    f"Targeting '{clean_topic}' for a Mid-level role. "
                    f"Frame a realistic workplace scenario at the company: evaluate process integration, "
                    f"caching strategies, optimization, trade-offs, and failure recovery."
                ),
                follow_up_allowed=True,
                context_note="Mid-level: evaluate system integration and production problem solving.",
            )
        elif norm_level == "SENIOR":
            return QuestionFraming(
                topic=clean_topic,
                level=norm_level,
                depth="distributed_scale_and_consistency",
                framing_instruction=(
                    f"Targeting '{clean_topic}' for a Senior role. "
                    f"Challenge them with large-scale distributed constraints (100k+ RPS, CAP theorem, or high-complexity trade-offs), "
                    f"risk mitigation, strategic decision-making, and trade-off analysis."
                ),
                follow_up_allowed=True,
                context_note="Senior level: evaluate advanced strategy and trade-off analysis.",
            )
        else:  # ARCHITECT / LEAD
            return QuestionFraming(
                topic=clean_topic,
                level=norm_level,
                depth="system_governance_and_trade_offs",
                framing_instruction=(
                    f"Targeting '{clean_topic}' for a Lead / Architect / Manager role. "
                    f"Explore high-level decision records (ADRs), organizational scalability, "
                    f"governance, risk management, and long-term cost/impact trade-offs."
                ),
                follow_up_allowed=True,
                context_note="Architect level: evaluate strategic architecture and system governance.",
            )
