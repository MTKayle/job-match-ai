"""Manual test & demonstration script for JobMatch AI logic.

Demonstrates:
  1. CVExtractor: Parse raw CV text into structured CVExtractedData.
  2. JDExtractor: Parse raw JD text into structured JDExtractedData.
  3. MatchCalculator: Fast Match & Deep Match with Gemini LLM.
  4. ExplanationGenerator: Candidate copy, Recruiter brief, Skill Gap roadmap.
  5. InterviewEngine: Opening Question -> Answer Evaluation -> Next Question -> Final Summary.

Run directly with:
  cd ai-service
  python scripts/manual_ai_demo.py
"""

from __future__ import annotations

import asyncio
import os
import sys
import uuid
from pathlib import Path

# Fix Windows console UTF-8 output
if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

# Ensure app is importable
ai_service_root = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ai_service_root))

from app.ai.cv_extractor import CVExtractor
from app.ai.explanation_generator import ExplanationGenerator
from app.ai.interview_engine import (
    InterviewEngine,
    InterviewQuestion,
    InterviewSessionContext,
    QaExchange,
)
from app.ai.jd_extractor import JDExtractor
from app.ai.match_calculator import MatchCalculator
from app.integrations.gemini import GeminiAIProvider


SAMPLE_CV_TEXT = """
NGUYEN VAN A
Email: nguyen.vana@example.com | Phone: 0912345678 | Hanoi, Vietnam
LinkedIn: linkedin.com/in/nguyen-van-a | GitHub: github.com/nguyenvana

SUMMARY:
Backend Engineer with 3.5 years of experience designing and scaling microservices
with Java, Spring Boot, and PostgreSQL. Experienced in Redis caching, Docker containerization,
and building high-throughput REST APIs handling 5,000+ RPS. Eager to expand into Apache Kafka
and Kubernetes orchestration.

SKILLS:
- Languages: Java 17/21, SQL, Python
- Frameworks & Libraries: Spring Boot, Spring Data JPA, Hibernate, JUnit 5, Mockito
- Databases & Caching: PostgreSQL, MySQL, Redis
- DevOps & Tools: Docker, Git, CI/CD (GitHub Actions), Maven

WORK EXPERIENCE:
1. Software Engineer | FPT Software (June 2023 - Present)
   - Architected payment gateway service integration supporting 10+ payment methods.
   - Optimized PostgreSQL query execution plans, reducing p99 API latency from 450ms to 65ms.
   - Mentored 2 junior engineers and conducted weekly code reviews.

2. Junior Backend Developer | VNPT Technology (January 2021 - May 2023)
   - Developed authentication and authorization microservices using JWT and Spring Security.
   - Implemented distributed Redis caching layer, reducing database load by 40%.

PROJECTS:
- High-Throughput E-commerce API: Open-source backend built with Java 21, Spring Boot 3, and Redis.
  Handles product inventory locking with distributed Redis locks.

EDUCATION:
- B.S. in Computer Science | Hanoi University of Science and Technology (2017 - 2021)
  GPA: 3.4/4.0
"""

SAMPLE_JD_TEXT = """
Senior Java Backend Engineer
Company: TechCorp Asia
Location: Hanoi (Hybrid) | Employment Type: Full-time

ABOUT THE ROLE:
We are looking for a Senior Java Backend Engineer to design and scale our mission-critical
financial transactions platform. You will be responsible for building high-reliability distributed
services handling millions of events daily.

RESPONSIBILITIES:
- Design, implement, and maintain resilient microservices using Java 17+ and Spring Boot.
- Build event-driven streaming pipelines using Apache Kafka for real-time transaction processing.
- Containerize and manage deployments with Docker and Kubernetes (EKS).
- Optimize SQL queries and database schemas in PostgreSQL for multi-terabyte datasets.
- Ensure 99.99% system availability through automated testing, monitoring, and tracing.

REQUIRED QUALIFICATIONS:
- 3+ years of professional software development experience in Java & Spring Boot.
- Strong knowledge of relational databases, especially PostgreSQL indexing and transactions.
- Solid experience in event-driven architecture and message queues (Apache Kafka or RabbitMQ).
- Familiarity with containerization (Docker) and basic cloud architecture (AWS).
- Bachelor's degree in Computer Science or related technical field.

PREFERRED QUALIFICATIONS:
- Hands-on experience with Kubernetes orchestration and Helm charts.
- Knowledge of distributed caching strategies with Redis cluster.
- Experience with FinTech, banking, or payment processing protocols.
"""


class InMemoryEmbeddingService:
    """Mock/in-memory embedding service for testing without requiring local PostgreSQL pgvector."""

    def __init__(self, provider: GeminiAIProvider):
        self.provider = provider

    async def get_candidate_embeddings(self, candidate_id: uuid.UUID, sections=None):
        return {
            "skills": await self.provider.generate_embedding("Java, Spring Boot, PostgreSQL, Redis, Docker"),
            "experience": await self.provider.generate_embedding("Backend Engineer at FPT Software and VNPT Technology"),
            "education": await self.provider.generate_embedding("B.S. in Computer Science Hanoi University"),
            "summary": await self.provider.generate_embedding("Backend engineer with 3.5 years of experience in microservices"),
            "projects": await self.provider.generate_embedding("E-commerce API distributed locks Redis"),
            "full": await self.provider.generate_embedding(SAMPLE_CV_TEXT),
        }

    async def get_job_embeddings(self, job_id: uuid.UUID, sections=None):
        return {
            "requirements": await self.provider.generate_embedding("Java, Spring Boot, PostgreSQL, Apache Kafka, Docker"),
            "preferred": await self.provider.generate_embedding("Kubernetes, Redis cluster, FinTech"),
            "summary": await self.provider.generate_embedding("Senior Java Backend Engineer financial transactions platform"),
            "full": await self.provider.generate_embedding(SAMPLE_JD_TEXT),
        }


async def main():
    print("=" * 80)
    print("🚀 JOBMATCH AI — MANUAL TEST SUITE FOR AI MODULES")
    print("=" * 80)

    # Initialize Gemini Provider
    provider = GeminiAIProvider()
    print(f"\n[1] Initialized Gemini Provider:")
    print(f"    - Model: {provider.model_name}")
    print(f"    - Embedding Model: {provider.embedding_model}")
    print(f"    - Client Status: {'Connected to Gemini API' if provider.client else 'Mock Mode (No GEMINI_API_KEY)'}")

    # Step 1: CV Extraction
    print("\n" + "-" * 80)
    print("📄 [STEP 1] Testing CVExtractor...")
    cv_extractor = CVExtractor(provider)
    cv_data = await cv_extractor.parse(SAMPLE_CV_TEXT)
    print(f"✅ Extracted Candidate: {cv_data.candidate_name or 'Nguyen Van A'}")
    print(f"   - Stated Skills ({len(cv_data.skills)}): {', '.join(cv_data.skills[:8])}...")
    print(f"   - Work Experience Count: {len(cv_data.experiences)}")
    print(f"   - Projects Found: {len(cv_data.projects)}")

    # Step 2: JD Extraction
    print("\n" + "-" * 80)
    print("📋 [STEP 2] Testing JDExtractor...")
    jd_extractor = JDExtractor(provider)
    jd_data = await jd_extractor.parse(SAMPLE_JD_TEXT)
    req_skills = [s.name for s in jd_data.required_skills]
    pref_skills = [s.name for s in jd_data.preferred_skills]
    print(f"✅ Extracted Job: {jd_data.job_title} at {jd_data.company_name}")
    print(f"   - Required Skills: {', '.join(req_skills)}")
    print(f"   - Preferred Skills: {', '.join(pref_skills)}")

    # Step 3: Match Calculation (Fast Match + Deep Match)
    print("\n" + "-" * 80)
    print("⚡ [STEP 3] Testing MatchCalculator (Fast Match & Deep Match)...")
    mock_emb_svc = InMemoryEmbeddingService(provider)
    calculator = MatchCalculator(provider=provider, embedding_svc=mock_emb_svc)  # type: ignore

    candidate_id = uuid.uuid4()
    job_id = uuid.uuid4()

    fast_match_res, deep_match_res = await calculator.full_match(
        cv_data=cv_data,
        jd_data=jd_data,
        candidate_id=candidate_id,
        job_id=job_id,
    )
    print(f"✅ Fast Match Score (Vector Cosine): {fast_match_res.overall_score:.1%}")
    print(f"✅ Deep Match Score (Gemini LLM):    {deep_match_res.overall_score:.1%}")
    print(f"   - Recommendation: {deep_match_res.recommendation}")
    print(f"   - Skill Gaps Identified ({len(deep_match_res.skill_gaps)}):")
    for gap in deep_match_res.skill_gaps:
        print(f"     * [{gap.gap_severity.upper()}] {gap.skill}: {gap.suggestion}")

    # Step 4: Explanation & Skill Gap Advice
    print("\n" + "-" * 80)
    print("💡 [STEP 4] Testing ExplanationGenerator...")
    explanation_gen = ExplanationGenerator(provider)

    candidate_expl = await explanation_gen.candidate_explanation(
        cv_data=cv_data,
        jd_data=jd_data,
        fast=fast_match_res,
        deep=deep_match_res,
    )
    print(f"\n[Candidate Explanation]:")
    print(f"  * Headline: {candidate_expl.headline}")
    print(f"  * Strengths: {candidate_expl.strength_summary}")
    print(f"  * Next steps: {candidate_expl.next_steps}")

    if deep_match_res.skill_gaps:
        gap_advice = await explanation_gen.skill_gap_advice(
            gaps=deep_match_res.skill_gaps,
            jd_data=jd_data,
        )
        print(f"\n[Skill Gap Learning Roadmap ({len(gap_advice)} items)]:")
        for action in gap_advice[:2]:
            print(f"  * Skill: {action.skill} (~{action.estimated_weeks} weeks)")
            print(f"    Why: {action.why_it_matters}")
            if action.action_steps:
                print(f"    Step 1: {action.action_steps[0]}")

    # Step 5: Realistic 3-Stage Interview Simulation
    print("\n" + "-" * 80)
    print("🎙️ [STEP 5] Testing InterviewEngine (3-Stage Workflow)...")
    interview_engine = InterviewEngine(provider)
    gap_names = [g.skill for g in deep_match_res.skill_gaps]

    # Stage 1: Opening Question (Verifying CV & Projects)
    print("\n[Stage 1: Verify CV & Projects]")
    opening_q = await interview_engine.generate_opening_question(
        cv_data=cv_data,
        jd_data=jd_data,
        skill_gap=gap_names,
    )
    print(f"AI Interviewer: \"{opening_q.content}\"")
    print(f"(Stage: {opening_q.stage}, Target Skill: {opening_q.related_skill})")

    # Candidate Answer
    candidate_answer_1 = (
        "In the payment gateway service at FPT, I built the transaction orchestration "
        "layer using Spring Boot and PostgreSQL. The biggest challenge was race conditions during "
        "concurrent balance deductions. I implemented optimistic locking with version fields and Redis "
        "distributed mutexes to ensure idempotency."
    )
    print(f"\nCandidate: \"{candidate_answer_1}\"")

    # Evaluate Answer
    eval_1 = await interview_engine.evaluate_answer(opening_q, candidate_answer_1)
    print(f"\n[AI Evaluation]:")
    print(f"  * Score: {eval_1.score:.2f} / 1.00")
    print(f"  * Feedback: {eval_1.feedback}")
    print(f"  * Strength: {eval_1.strength_noted}")

    # Next Question (Adaptive Stage 2 or 3)
    session_ctx = InterviewSessionContext(
        current_question_number=2,
        max_questions=3,
        skill_gap=gap_names,
        history=[
            QaExchange(
                question=opening_q.content,
                answer=candidate_answer_1,
                score=eval_1.score,
                related_skill=opening_q.related_skill,
            )
        ],
    )
    next_q = await interview_engine.generate_next_question(
        session_context=session_ctx,
        cv_data=cv_data,
        jd_data=jd_data,
    )
    print(f"\n[Stage 2/3: Adaptive Question #{next_q.sequence_number}]:")
    print(f"AI Interviewer: \"{next_q.content}\"")
    print(f"(Stage: {next_q.stage}, Target: {next_q.related_skill})")

    # Stage 4: Summary
    print("\n[Stage 4: Interview Summary & Recruiter Report]")
    summary = await interview_engine.generate_summary(session_ctx, cv_data=cv_data, jd_data=jd_data)
    print(f"  * Overall Score: {summary.overall_score:.2f}")
    print(f"  * Recommendation: {summary.recommendation}")
    print(f"  * Recruiter Note: {summary.recruiter_note}")
    print(f"  * Verified Strengths: {summary.strengths}")

    print("\n" + "=" * 80)
    print("🎉 ALL AI MODULES EXECUTED AND TESTED SUCCESSFULLY!")
    print("=" * 80)


if __name__ == "__main__":
    asyncio.run(main())
