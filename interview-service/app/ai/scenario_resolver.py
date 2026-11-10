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
        clean_topic = topic.strip() if topic else "General Engineering"

        # Case 1: Candidate explicitly lists the topic in their CV
        if has_cv_evidence:
            if norm_level in ("INTERN", "FRESHER"):
                return QuestionFraming(
                    topic=clean_topic,
                    level=norm_level,
                    depth="practical_verification",
                    framing_instruction=(
                        f"Candidate explicitly lists '{clean_topic}' in their CV/projects. "
                        f"Do NOT avoid or censor this advanced topic. Ask how they personally configured "
                        f"and used '{clean_topic}' in their project, probe whether they wrote the implementation "
                        f"themselves vs copying boilerplate/tutorials, and ask what technical challenge they solved."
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
                        f"Probe implementation specifics: how they structured error handling, "
                        f"how they debugged issues, and what edge cases or performance quirks they encountered."
                    ),
                    follow_up_allowed=True,
                    context_note="Junior level with CV experience: evaluate clean code and error handling.",
                )
            elif norm_level == "MID_LEVEL":
                return QuestionFraming(
                    topic=clean_topic,
                    level=norm_level,
                    depth="architecture_trade_offs",
                    framing_instruction=(
                        f"Candidate has proven background in '{clean_topic}'. "
                        f"Challenge their architectural choices: why they chose '{clean_topic}' over alternatives, "
                        f"how they handled caching, query execution, connection pooling, or asynchronous messaging, "
                        f"and how their solution handled production traffic spikes."
                    ),
                    follow_up_allowed=True,
                    context_note="Mid-level with CV experience: probe architecture decisions and production readiness.",
                )
            else:  # SENIOR / LEAD / ARCHITECT
                return QuestionFraming(
                    topic=clean_topic,
                    level=norm_level,
                    depth="distributed_systems_and_resilience",
                    framing_instruction=(
                        f"Senior/Lead candidate with claimed expertise in '{clean_topic}'. "
                        f"Examine high availability (99.99% SLA), fault tolerance, distributed data consistency "
                        f"(CAP/Saga), failover mechanisms, and latency vs cost trade-offs in high-throughput environments."
                    ),
                    follow_up_allowed=True,
                    context_note="Senior/Architect with CV experience: probe high-scale system design and trade-offs.",
                )

        # Case 2: Pure JD requirement without specific CV evidence
        if norm_level in ("INTERN", "FRESHER"):
            return QuestionFraming(
                topic=clean_topic,
                level=norm_level,
                depth="concept_and_foundations",
                framing_instruction=(
                    f"Targeting '{clean_topic}' for an Intern/Fresher role. "
                    f"Focus on core mechanisms, foundational principles (e.g. data structures, memory layout, "
                    f"protocol basics, OOP/DSA concepts), and ask them to reason through a small practical problem."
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
                    f"Focus on practical production usage: RESTful API design, database transactions, basic indexing, "
                    f"input validation, and unit testing with '{clean_topic}'."
                ),
                follow_up_allowed=True,
                context_note="Junior level: evaluate practical software engineering craftsmanship.",
            )
        elif norm_level == "MID_LEVEL":
            return QuestionFraming(
                topic=clean_topic,
                level=norm_level,
                depth="production_architecture",
                framing_instruction=(
                    f"Targeting '{clean_topic}' for a Mid-level role. "
                    f"Frame a realistic production scenario at the company: evaluate microservices communication, "
                    f"caching strategies (Redis Cache-Aside), message queue patterns, DB tuning, and failure recovery."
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
                    f"Targeting '{clean_topic}' for a Senior Engineering role. "
                    f"Challenge them with large-scale distributed constraints (100k+ RPS, multi-region replication, "
                    f"CAP theorem, distributed locking, Saga transactions, and observability)."
                ),
                follow_up_allowed=True,
                context_note="Senior level: evaluate distributed system design and trade-off analysis.",
            )
        else:  # ARCHITECT / LEAD
            return QuestionFraming(
                topic=clean_topic,
                level=norm_level,
                depth="system_governance_and_trade_offs",
                framing_instruction=(
                    f"Targeting '{clean_topic}' for a Lead / Solution Architect role. "
                    f"Explore high-level architectural decision records (ADRs), organizational scalability, "
                    f"disaster recovery (RTO/RPO), zero-downtime migrations, and total cost of ownership (TCO) trade-offs."
                ),
                follow_up_allowed=True,
                context_note="Architect level: evaluate strategic architecture and system governance.",
            )
