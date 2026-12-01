"""Seed demo embeddings for testing internal matching APIs.

This script embeds a sample Candidate and a sample Job directly into PostgreSQL
pgvector (candidate_embeddings and job_embeddings).
After running this, the internal matching APIs can be fully tested with real vector scores:
  - GET  /internal/matching/fast-match?candidate_id=...&job_id=...
  - POST /internal/matching/deep-match
  - GET  /internal/matching/recommendations?candidate_id=...
"""

import asyncio
import logging
from uuid import UUID

from app.ai.embedding_service import CandidateSections, JobSections, make_embedding_service
from app.db.session import SessionLocal
from app.integrations.gemini import GeminiAIProvider

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("seed_demo")

# Default demo UUIDs (matching Swagger default examples)
DEFAULT_CANDIDATE_ID = UUID("8dd0ff09-0dec-4d9a-980c-5c91f7c0fa2f")
DEFAULT_JOB_ID = UUID("42d607b7-8b57-47af-96c0-f3bfdd18c8c4")


async def seed_data(candidate_id: UUID = DEFAULT_CANDIDATE_ID, job_id: UUID = DEFAULT_JOB_ID) -> None:
    logger.info("Connecting to DB and Gemini to seed embeddings...")
    provider = GeminiAIProvider()

    async with SessionLocal() as db:
        service = make_embedding_service(provider=provider, db=db)

        # 1. Candidate Sections
        candidate_sections = CandidateSections(
            summary="Senior Backend Engineer with 5 years experience in building high-throughput microservices using Java, Spring Boot, Kafka, and PostgreSQL.",
            skills="Java, Spring Boot, Apache Kafka, PostgreSQL, Docker, Kubernetes, Redis, Microservices, RESTful API, Git",
            experience="5 years at Tech Solutions Corp: Designed distributed event-driven payment processing pipeline using Spring Boot and Kafka, handling 15,000 req/sec. Optimized PostgreSQL queries and connection pooling.",
            education="Bachelor of Science in Software Engineering, Hanoi University of Science and Technology, graduated with Distinction.",
            projects="Real-time E-commerce Order Management System with Spring Boot and Kafka. Distributed Caching Layer with Redis.",
            full="Nguyen Van A - Senior Backend Engineer. 5 years experience. Skills: Java, Spring Boot, Kafka, Postgres, Docker.",
        )

        logger.info("Embedding Candidate (%s)...", candidate_id)
        c_res = await service.embed_candidate(candidate_id=candidate_id, sections=candidate_sections)
        logger.info("Candidate embedded: %d sections processed: %s", len(c_res.sections_processed), c_res.sections_processed)

        # 2. Job Sections
        job_sections = JobSections(
            title="Senior Java Backend Engineer",
            summary="Join our core fintech engineering team to design and scale high-concurrency microservice platforms.",
            responsibilities="Design, build and maintain resilient microservices in Java and Spring Boot. Architect message-driven flows with Kafka. Optimize database schemas in PostgreSQL.",
            requirements="Java, Spring Boot, Apache Kafka, PostgreSQL, Docker, Microservices, CI/CD",
            preferred="Kubernetes, AWS Cloud, Redis, High Concurrency Optimization",
            benefits="Competitive salary ($2500 - $4000), 13th month salary, hybrid work, MacBook Pro provided.",
            full="Senior Java Backend Engineer at FPT Software AI Lab. Requirements: Java, Spring Boot, Kafka, PostgreSQL.",
        )

        logger.info("Embedding Job (%s)...", job_id)
        j_res = await service.embed_job(job_id=job_id, sections=job_sections)
        logger.info("Job embedded: %d sections processed: %s", len(j_res.sections_processed), j_res.sections_processed)

        await db.commit()
        logger.info("Successfully committed demo embeddings to PostgreSQL!")


if __name__ == "__main__":
    asyncio.run(seed_data())
