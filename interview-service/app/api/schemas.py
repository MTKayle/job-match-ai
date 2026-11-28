"""Pydantic schemas and DTOs for the Interview Service REST APIs."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, computed_field


class CreateInternalSessionRequest(BaseModel):
    """Payload for internal session creation from Java Core."""

    model_config = ConfigDict(populate_by_name=True)

    candidate_id: UUID = Field(alias="candidateId")
    job_id: UUID = Field(alias="jobId")
    cv_id: UUID | None = Field(default=None, alias="cvId")
    application_id: UUID | None = Field(default=None, alias="applicationId")
    interview_type: str = Field(default="PRACTICE", alias="interviewType")
    idempotency_key: str | None = Field(default=None, alias="idempotencyKey")
    mode: str = Field(default="TEXT")
    language: str = Field(default="flexible")
    max_questions: int | None = Field(default=None, alias="maxQuestions", ge=1)
    snapshot_data: dict[str, Any] | None = Field(default=None, alias="snapshotData")
    voice_provider: str | None = Field(default="LIVE_S2S", alias="voiceProvider")
    provider_config: dict[str, Any] | None = Field(default=None, alias="providerConfig")


class InterviewSessionResponse(BaseModel):
    """DTO matching Java Core InterviewSessionResponse."""

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )

    id: UUID
    candidate_id: UUID = Field(alias="candidateId")
    job_id: UUID = Field(alias="jobId")
    cv_id: UUID | None = Field(default=None, alias="cvId")
    application_id: UUID | None = Field(default=None, alias="applicationId")
    interview_type: str = Field(default="PRACTICE", alias="interviewType")
    idempotency_key: str | None = Field(default=None, alias="idempotencyKey")
    status: str
    current_state: str = Field(default="INTRODUCTION", alias="currentState")
    turns_in_state: int = Field(default=0, alias="turnsInState")
    followups_in_state: int = Field(default=0, alias="followupsInState")
    mode: str
    language: str
    max_questions: int | None = Field(default=None, alias="maxQuestions")
    voice_provider: str = Field(default="LIVE_S2S", alias="voiceProvider")
    provider_config: dict[str, Any] | None = Field(default=None, alias="providerConfig")
    session_token: str | None = Field(default=None, alias="sessionToken")
    token_expires_at: datetime | None = Field(default=None, alias="tokenExpiresAt")
    overall_score: Decimal | float | None = Field(default=None, alias="overallScore")
    started_at: datetime | None = Field(default=None, alias="startedAt")
    completed_at: datetime | None = Field(default=None, alias="completedAt")
    created_at: datetime = Field(alias="createdAt")
    updated_at: datetime = Field(alias="updatedAt")

    @computed_field(alias="wsUrl")
    @property
    def ws_url(self) -> str | None:
        if self.session_token and self.id:
            return f"/ws/interview/{self.id}?token={self.session_token}"
        return None


class InterviewReportResponse(BaseModel):
    """DTO matching Java Core InterviewReportResponse."""

    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
    )

    session_id: UUID = Field(alias="sessionId")
    candidate_id: UUID = Field(alias="candidateId")
    job_id: UUID = Field(alias="jobId")
    job_title: str = Field(default="", alias="jobTitle")
    status: str
    overall_score: Decimal | float | None = Field(default=None, alias="overallScore")
    final_report: Any = Field(default=None, alias="finalReport")
    completed_at: datetime | None = Field(default=None, alias="completedAt")
    created_at: datetime = Field(alias="createdAt")
