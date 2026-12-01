"""Internal REST API endpoints for Java Core session management."""

from __future__ import annotations

import asyncio
import logging
import secrets
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.adapter import extract_job_title
from app.api.deps import validate_internal_key
from app.api.schemas import (
    CreateInternalSessionRequest,
    InterviewReportResponse,
    InterviewSessionResponse,
)
from app.core.config import settings
from app.db.models import (
    InterviewEvidence,
    InterviewSession,
    InterviewTranscript,
    InterviewTurn,
)
from app.db.session import get_db_session

router = APIRouter(dependencies=[Depends(validate_internal_key)])
logger = logging.getLogger(__name__)

_session_locks: dict[tuple[UUID, UUID], tuple[asyncio.Lock, int]] = {}
_session_locks_guard = asyncio.Lock()


@asynccontextmanager
async def _candidate_job_lock(candidate_id: UUID, job_id: UUID):
    """Serialize concurrent session creation requests for the identical (candidate_id, job_id)."""
    key = (candidate_id, job_id)
    async with _session_locks_guard:
        if key in _session_locks:
            lock, ref_count = _session_locks[key]
            _session_locks[key] = (lock, ref_count + 1)
        else:
            lock = asyncio.Lock()
            _session_locks[key] = (lock, 1)

    acquired = False
    try:
        await lock.acquire()
        acquired = True
        yield
    finally:
        if acquired:
            lock.release()
        async with _session_locks_guard:
            current_lock, ref_count = _session_locks.get(key, (lock, 0))
            if ref_count <= 1:
                _session_locks.pop(key, None)
            else:
                _session_locks[key] = (current_lock, ref_count - 1)


@router.post(
    "/sessions",
    response_model=InterviewSessionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new interview session",
)
async def create_internal_session(
    payload: CreateInternalSessionRequest,
    idempotency_key_header: str | None = Header(default=None, alias="Idempotency-Key"),
    db: AsyncSession = Depends(get_db_session),
) -> InterviewSessionResponse:
    """Create a new interview session requested by Java Core.

    Validates X-Internal-Key, supports Idempotency Key safe replay,
    prevents duplicate active/pending sessions per (candidate_id, job_id),
    allows new sessions when prior sessions are COMPLETED,
    and returns initial session details including a 1-hour sessionToken.
    """
    effective_idempotency_key = idempotency_key_header or payload.idempotency_key

    # 1. Fast Idempotency Replay Check (outside lock or inside lock)
    if effective_idempotency_key:
        idemp_query = select(InterviewSession).where(
            InterviewSession.idempotency_key == effective_idempotency_key
        )
        idemp_result = await db.execute(idemp_query)
        existing_replayed = idemp_result.scalars().first()
        if existing_replayed:
            # Safe Replay: Identical operation retry (e.g. client timeout or network retry)
            return InterviewSessionResponse.model_validate(existing_replayed)

    async with _candidate_job_lock(payload.candidate_id, payload.job_id):
        # Double check idempotency under lock
        if effective_idempotency_key:
            idemp_query = select(InterviewSession).where(
                InterviewSession.idempotency_key == effective_idempotency_key
            )
            idemp_result = await db.execute(idemp_query)
            existing_replayed = idemp_result.scalars().first()
            if existing_replayed:
                return InterviewSessionResponse.model_validate(existing_replayed)

        # 2. Check for conflicting ACTIVE or PENDING session for this candidate and job
        query = select(InterviewSession).where(
            InterviewSession.candidate_id == payload.candidate_id,
            InterviewSession.job_id == payload.job_id,
            InterviewSession.status.in_(["PENDING", "ACTIVE"]),
        )
        result = await db.execute(query)
        active_conflict = result.scalars().first()
        if active_conflict:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An active or pending interview session already exists for this job",
            )

        # 3. Generate 1-hour session token
        session_token = secrets.token_urlsafe(32)
        now = datetime.now(UTC)
        token_expires_at = now + timedelta(seconds=settings.session_token_ttl_seconds)

        # 4. Persist new InterviewSession in PENDING status
        new_session = InterviewSession(
            candidate_id=payload.candidate_id,
            job_id=payload.job_id,
            cv_id=payload.cv_id,
            application_id=payload.application_id,
            interview_type=payload.interview_type or "PRACTICE",
            idempotency_key=effective_idempotency_key,
            status="PENDING",
            current_state="INTRODUCTION",
            turns_in_state=0,
            followups_in_state=0,
            mode=payload.mode,
            language=payload.language,
            max_questions=payload.max_questions,
            session_token=session_token,
            token_expires_at=token_expires_at,
            snapshot_data=payload.snapshot_data,
            voice_provider=payload.voice_provider or settings.default_voice_provider,
            provider_config=payload.provider_config or {},
            created_at=now,
            updated_at=now,
        )
        db.add(new_session)
        try:
            await db.commit()
            await db.refresh(new_session)
        except IntegrityError as exc:
            await db.rollback()
            # Multi-worker / multi-pod race condition defense:
            if effective_idempotency_key:
                idemp_res = await db.execute(
                    select(InterviewSession).where(
                        InterviewSession.idempotency_key == effective_idempotency_key
                    )
                )
                replayed = idemp_res.scalars().first()
                if replayed:
                    return InterviewSessionResponse.model_validate(replayed)

            err_text = str(getattr(exc, "orig", exc) or exc).lower()
            is_duplicate_conflict = (
                "uq_interview_active_candidate_job" in err_text
                or "uq_interview_sessions_idempotency_key" in err_text
                or "unique constraint" in err_text
                or "duplicate key" in err_text
            )
            if is_duplicate_conflict:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="An active or pending interview session already exists for this job",
                ) from exc

            logger.error(
                "[InternalSessions] Non-unique IntegrityError creating session for candidate=%s job=%s: %s",
                payload.candidate_id,
                payload.job_id,
                err_text,
            )
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Database constraint error while creating interview session",
            ) from exc

        return InterviewSessionResponse.model_validate(new_session)


@router.get(
    "/sessions/{sessionId}",
    response_model=InterviewSessionResponse,
    summary="Fetch interview session details by ID",
)
async def get_internal_session(
    sessionId: UUID,
    include_token: bool = Query(default=False, alias="includeToken"),
    db: AsyncSession = Depends(get_db_session),
) -> InterviewSessionResponse:
    """Fetch session details. The sessionToken is masked to null for standard read queries (M3 contract).
    When includeToken=True is requested for an active/pending session, sessionToken is preserved.
    """
    result = await db.execute(
        select(InterviewSession).where(InterviewSession.id == sessionId)
    )
    session = result.scalars().first()
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"InterviewSession not found with id: {sessionId}",
        )

    resp = InterviewSessionResponse.model_validate(session)
    now_utc = datetime.now(UTC)
    is_active = session.status in ("PENDING", "ACTIVE") and (
        session.token_expires_at is None or session.token_expires_at.replace(tzinfo=UTC) > now_utc
    )
    if not (include_token and is_active):
        resp.session_token = None
    return resp


@router.get(
    "/candidates/{candidateId}/sessions",
    response_model=list[InterviewSessionResponse],
    summary="List interview sessions for candidate (path param)",
)
async def list_candidate_sessions_by_path(
    candidateId: UUID,
    response: Response,
    page: int | None = Query(default=None, ge=0),
    size: int | None = Query(default=None, ge=1, le=100),
    db: AsyncSession = Depends(get_db_session),
) -> list[InterviewSessionResponse]:
    """Internal query endpoint for listing interview sessions belonging to candidateId."""
    return await _query_candidate_sessions(candidateId, db, response, page=page, size=size)


@router.get(
    "/sessions",
    response_model=list[InterviewSessionResponse],
    summary="List interview sessions (optional candidateId query filter)",
)
async def list_internal_sessions(
    response: Response,
    candidateId: UUID | None = Query(default=None, alias="candidateId"),
    page: int | None = Query(default=None, ge=0),
    size: int | None = Query(default=None, ge=1, le=100),
    db: AsyncSession = Depends(get_db_session),
) -> list[InterviewSessionResponse]:
    """Query sessions matching Java Core's GET /internal/sessions?candidateId=...&page=...&size=... query contract."""
    count_query = select(func.count(InterviewSession.id))
    query = select(InterviewSession)
    if candidateId is not None:
        count_query = count_query.where(InterviewSession.candidate_id == candidateId)
        query = query.where(InterviewSession.candidate_id == candidateId)

    total_count = int((await db.execute(count_query)).scalar_one() or 0)
    response.headers["X-Total-Count"] = str(total_count)

    query = query.order_by(InterviewSession.created_at.desc())
    if page is not None and size is not None:
        query = query.offset(page * size).limit(size)
    elif size is not None:
        query = query.limit(size)

    result = await db.execute(query)
    sessions = result.scalars().all()

    responses = []
    for s in sessions:
        r = InterviewSessionResponse.model_validate(s)
        r.session_token = None
        responses.append(r)
    return responses


@router.get(
    "/sessions/{sessionId}/report",
    response_model=InterviewReportResponse,
    summary="Fetch interview evaluation report by session ID",
)
async def get_internal_session_report(
    sessionId: UUID,
    db: AsyncSession = Depends(get_db_session),
) -> InterviewReportResponse:
    """Fetch evaluation report for the session, resolving jobTitle from snapshotData."""
    result = await db.execute(
        select(InterviewSession).where(InterviewSession.id == sessionId)
    )
    session = result.scalars().first()
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"InterviewSession not found with id: {sessionId}",
        )
    if session.final_report is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"InterviewReport not found for session: {sessionId}",
        )

    report_data = dict(session.final_report) if isinstance(session.final_report, dict) else {}

    # Dynamically inject transcripts if not already embedded
    if not report_data.get("transcripts"):
        trans_res = await db.execute(
            select(InterviewTranscript)
            .where(InterviewTranscript.session_id == sessionId)
            .order_by(InterviewTranscript.created_at.asc())
        )
        transcripts = trans_res.scalars().all()
        if transcripts:
            report_data["transcripts"] = [
                {
                    "id": str(tr.id),
                    "speaker": tr.speaker,
                    "content": tr.content,
                    "created_at": tr.created_at.isoformat() if tr.created_at else None,
                    "start_time_ms": tr.start_time_ms,
                    "end_time_ms": tr.end_time_ms,
                }
                for tr in transcripts
            ]

    # Dynamically inject qa_history if not already embedded
    if not report_data.get("qa_history"):
        turns_res = await db.execute(
            select(InterviewTurn)
            .where(InterviewTurn.session_id == sessionId)
            .order_by(InterviewTurn.turn_index.asc())
        )
        turns = turns_res.scalars().all()
        if turns:
            report_data["qa_history"] = [
                {
                    "turn_index": t.turn_index,
                    "stage": t.stage,
                    "question": t.question_text,
                    "answer": t.candidate_transcript or "",
                }
                for t in turns
            ]

    # Dynamically inject evidences if not already embedded
    if not report_data.get("evidences"):
        ev_res = await db.execute(
            select(InterviewEvidence)
            .where(InterviewEvidence.session_id == sessionId)
        )
        ev_rows = ev_res.scalars().all()
        if ev_rows:
            report_data["evidences"] = [
                {
                    "skill_name": e.skill_name,
                    "claim": e.claim,
                    "evidence_quote": e.evidence_quote,
                    "score": float(e.confidence_score) if e.confidence_score is not None else 0.8,
                }
                for e in ev_rows
            ]

    job_title = extract_job_title(session.snapshot_data)
    return InterviewReportResponse(
        sessionId=session.id,
        candidateId=session.candidate_id,
        jobId=session.job_id,
        jobTitle=job_title,
        status=session.status,
        overallScore=session.overall_score,
        finalReport=report_data if report_data else session.final_report,
        completedAt=session.completed_at,
        createdAt=session.created_at,
    )


async def _query_candidate_sessions(
    candidate_id: UUID,
    db: AsyncSession,
    response: Response | None = None,
    page: int | None = None,
    size: int | None = None,
) -> list[InterviewSessionResponse]:
    count_query = select(func.count(InterviewSession.id)).where(
        InterviewSession.candidate_id == candidate_id
    )
    total_count = int((await db.execute(count_query)).scalar_one() or 0)
    if response is not None:
        response.headers["X-Total-Count"] = str(total_count)

    query = (
        select(InterviewSession)
        .where(InterviewSession.candidate_id == candidate_id)
        .order_by(InterviewSession.created_at.desc())
    )
    if page is not None and size is not None:
        query = query.offset(page * size).limit(size)
    elif size is not None:
        query = query.limit(size)

    result = await db.execute(query)
    sessions = result.scalars().all()

    responses = []
    for s in sessions:
        r = InterviewSessionResponse.model_validate(s)
        r.session_token = None
        responses.append(r)
    return responses
