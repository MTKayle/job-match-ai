"""API layer for JobMatch AI Interview Service."""

from __future__ import annotations

from app.api.adapter import (
    adapt_snapshot_data,
    extract_candidate_name,
    extract_job_title,
    extract_required_skills,
)
from app.api.deps import validate_internal_key
from app.api.schemas import (
    CreateInternalSessionRequest,
    InterviewReportResponse,
    InterviewSessionResponse,
)

__all__ = [
    "CreateInternalSessionRequest",
    "InterviewReportResponse",
    "InterviewSessionResponse",
    "adapt_snapshot_data",
    "extract_candidate_name",
    "extract_job_title",
    "extract_required_skills",
    "validate_internal_key",
]
