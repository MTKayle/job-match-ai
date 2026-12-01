from __future__ import annotations

from decimal import Decimal
from uuid import uuid4

from app.db.models import (
    CandidateProfileEmbedding,
    CvEmbedding,
    JobEmbedding,
    RecommendationResult,
)


def test_candidate_profile_embedding_model_instantiation() -> None:
    candidate_id = uuid4()
    dummy_vec = [0.1] * 768
    embedding = CandidateProfileEmbedding(
        candidate_id=candidate_id,
        section="skills",
        source_text="Python, FastAPI, Docker",
        embedding=dummy_vec,
        model_name="text-embedding-004",
    )
    assert embedding.candidate_id == candidate_id
    assert embedding.section == "skills"
    assert embedding.source_text == "Python, FastAPI, Docker"
    assert len(embedding.embedding) == 768
    assert embedding.model_name == "text-embedding-004"


def test_cv_embedding_model_instantiation() -> None:
    candidate_id = uuid4()
    cv_id = uuid4()
    dummy_vec = [0.15] * 768
    embedding = CvEmbedding(
        candidate_id=candidate_id,
        cv_id=cv_id,
        section="skills",
        source_text="React, TypeScript, Redux",
        embedding=dummy_vec,
        model_name="text-embedding-004",
    )
    assert embedding.candidate_id == candidate_id
    assert embedding.cv_id == cv_id
    assert embedding.section == "skills"
    assert embedding.source_text == "React, TypeScript, Redux"
    assert len(embedding.embedding) == 768
    assert embedding.model_name == "text-embedding-004"


def test_job_embedding_model_instantiation() -> None:
    job_id = uuid4()
    dummy_vec = [0.2] * 768
    embedding = JobEmbedding(
        job_id=job_id,
        section="requirements",
        source_text="Requires 3+ years experience in Python",
        embedding=dummy_vec,
        model_name="text-embedding-004",
    )
    assert embedding.job_id == job_id
    assert embedding.section == "requirements"
    assert embedding.source_text == "Requires 3+ years experience in Python"
    assert len(embedding.embedding) == 768
    assert embedding.model_name == "text-embedding-004"


def test_recommendation_result_model_instantiation() -> None:
    candidate_id = uuid4()
    job_id = uuid4()
    rec = RecommendationResult(
        candidate_id=candidate_id,
        job_id=job_id,
        score=Decimal("0.8950"),
        match_type="FAST_MATCH",
    )
    assert rec.candidate_id == candidate_id
    assert rec.job_id == job_id
    assert rec.score == Decimal("0.8950")
    assert rec.match_type == "FAST_MATCH"
