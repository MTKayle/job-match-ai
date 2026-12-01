"""Opaque-box test client for E2E Voice Interview testing.

Interacts with interview-service strictly over REST API, WebSocket Protocol v2,
and direct database state queries.
"""

from __future__ import annotations

import json
import types
from typing import Any, Self
from uuid import UUID, uuid4

import anyio
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker
from starlette.testclient import TestClient, WebSocketTestSession
from starlette.websockets import WebSocketDisconnect

from app.db.models import InterviewSession, InterviewTranscript, InterviewTurn


class _WebSocketSessionWrapper:
    """Context manager wrapper that binds an active WebSocket connection to OpaqueVoiceClient."""

    def __init__(self, client: OpaqueVoiceClient, ws_context: Any) -> None:
        self._client = client
        self._ws_context = ws_context
        self._ws: WebSocketTestSession | None = None

    def __enter__(self) -> Self:
        self._ws = self._ws_context.__enter__()
        self._client._set_active_ws(self._ws)
        return self

    def __exit__(
        self,
        exc_type: type[BaseException] | None,
        exc_val: BaseException | None,
        exc_tb: types.TracebackType | None,
    ) -> Any:
        try:
            return self._ws_context.__exit__(exc_type, exc_val, exc_tb)
        finally:
            self._client._clear_active_ws()

    # Delegate WebSocketTestSession methods for compatibility
    def send_bytes(self, data: bytes) -> None:
        assert self._ws is not None
        self._ws.send_bytes(data)

    def send_json(self, data: Any) -> None:
        assert self._ws is not None
        self._ws.send_json(data)

    def send_text(self, data: str) -> None:
        assert self._ws is not None
        self._ws.send_text(data)

    def receive_json(self) -> Any:
        return self._client.receive_event()

    def receive_bytes(self) -> bytes:
        return self._client.receive_audio_chunk()

    def close(self, code: int = 1000) -> None:
        if self._ws:
            self._ws.close(code=code)


class OpaqueVoiceClient:
    """Opaque-box client for orchestrating REST and WebSocket voice interactions."""

    def __init__(
        self,
        client: TestClient,
        session_factory: async_sessionmaker[AsyncSession],
        internal_key: str = "dev-internal-key-change-in-prod",
    ) -> None:
        self.client = client
        self.session_factory = session_factory
        self.internal_key = internal_key

        self.session_id: str | None = None
        self.token: str | None = None
        self.session_data: dict[str, Any] | None = None

        self.ws: WebSocketTestSession | None = None
        self._event_queue: list[dict[str, Any]] = []
        self._audio_queue: list[bytes] = []

    def _set_active_ws(self, ws: WebSocketTestSession) -> None:
        self.ws = ws
        self._event_queue.clear()
        self._audio_queue.clear()

    def _clear_active_ws(self) -> None:
        self.ws = None

    # -----------------------------------------------------------------------
    # REST Session Provisioning
    # -----------------------------------------------------------------------

    def create_session(
        self,
        job_title: str = "Software Engineer",
        seniority: str = "MID",
        voice_provider: str = "CASCADED",
        provider_config: dict[str, Any] | None = None,
        candidate_id: UUID | None = None,
        job_id: UUID | None = None,
        cv_id: UUID | None = None,
        idempotency_key: str | None = None,
        mode: str = "AUDIO",
        language: str = "vi",
        max_questions: int = 5,
        snapshot_data: dict[str, Any] | None = None,
    ) -> tuple[str, str]:
        """Call POST /internal/sessions to provision a new interview session."""
        cand_id = candidate_id or uuid4()
        j_id = job_id or uuid4()

        level_str = seniority if seniority.endswith("_LEVEL") else f"{seniority}_LEVEL"
        snap = snapshot_data or {
            "job": {
                "title": job_title,
                "level": level_str,
                "required_skills": ["Python", "System Design"],
            },
            "candidate": {
                "name": "Test Candidate",
            },
            "jd_context": {
                "required_skills": ["Python", "System Design"],
            },
        }

        payload: dict[str, Any] = {
            "candidateId": str(cand_id),
            "jobId": str(j_id),
            "interviewType": "PRACTICE",
            "mode": mode,
            "language": language,
            "maxQuestions": max_questions,
            "snapshotData": snap,
        }

        if cv_id is not None:
            payload["cvId"] = str(cv_id)
        if idempotency_key is not None:
            payload["idempotencyKey"] = idempotency_key
        if voice_provider is not None:
            payload["voiceProvider"] = voice_provider
        if provider_config is not None:
            payload["providerConfig"] = provider_config

        response = self.client.post(
            "/internal/sessions",
            json=payload,
            headers={"X-Internal-Key": self.internal_key},
        )

        if response.status_code != 201:
            raise RuntimeError(
                f"Failed to create session: status={response.status_code}, body={response.text}"
            )

        data = response.json()
        self.session_data = data
        self.session_id = str(data["id"])
        self.token = str(data.get("sessionToken", ""))
        return self.session_id, self.token

    # -----------------------------------------------------------------------
    # WebSocket Lifecycle & I/O
    # -----------------------------------------------------------------------

    def connect_ws(
        self,
        session_id: str | None = None,
        token: str | None = None,
    ) -> _WebSocketSessionWrapper:
        """Open WebSocket connection to /ws/interview/{session_id}?token={token}."""
        sid = session_id or self.session_id
        tok = token if token is not None else (self.token or "")
        if not sid:
            raise ValueError("No session_id provided or available.")

        url = f"/ws/interview/{sid}?token={tok}"
        ws_context = self.client.websocket_connect(url)
        return _WebSocketSessionWrapper(self, ws_context)

    def send_pcm_audio(self, pcm_bytes: bytes) -> None:
        """Send a binary frame of 16kHz 16-bit mono PCM audio to the server."""
        if not self.ws:
            raise RuntimeError("WebSocket is not connected. Use 'with client.connect_ws():'.")
        self.ws.send_bytes(pcm_bytes)

    def send_event(self, event_type: str, data: dict[str, Any] | None = None) -> None:
        """Send a JSON control event (Protocol v2) to the server."""
        if not self.ws:
            raise RuntimeError("WebSocket is not connected. Use 'with client.connect_ws():'.")
        payload = {"type": event_type, **(data or {})}
        self.ws.send_json(payload)

    def receive_event(self, timeout: float = 2.0) -> dict[str, Any]:
        """Receive the next server JSON event, queueing any incoming audio chunks."""
        if self._event_queue:
            return self._event_queue.pop(0)

        while True:
            msg = self._receive_raw_message(timeout=timeout)
            if msg["type"] == "websocket.close":
                raise WebSocketDisconnect(
                    code=msg.get("code", 1000), reason=msg.get("reason", "")
                )
            if "text" in msg:
                return json.loads(msg["text"])
            if "bytes" in msg:
                self._audio_queue.append(msg["bytes"])

    def receive_audio_chunk(self, timeout: float = 2.0) -> bytes:
        """Receive the next server 24kHz audio chunk, queueing any incoming JSON events."""
        if self._audio_queue:
            return self._audio_queue.pop(0)

        while True:
            msg = self._receive_raw_message(timeout=timeout)
            if msg["type"] == "websocket.close":
                raise WebSocketDisconnect(
                    code=msg.get("code", 1000), reason=msg.get("reason", "")
                )
            if "bytes" in msg:
                return msg["bytes"]
            if "text" in msg:
                self._event_queue.append(json.loads(msg["text"]))

    def _receive_raw_message(self, timeout: float = 2.0) -> dict[str, Any]:
        """Read a single raw ASGI WebSocket frame with timeout."""
        if not self.ws:
            raise RuntimeError("WebSocket is not connected.")

        async def _rec(rx: Any) -> Any:
            if timeout > 0:
                with anyio.fail_after(timeout):
                    return await rx.receive()
            return await rx.receive()

        if hasattr(self.ws, "portal") and hasattr(self.ws, "_send_rx"):
            try:
                return self.ws.portal.call(_rec, self.ws._send_rx)
            except TimeoutError:
                raise TimeoutError(f"Timed out after {timeout}s waiting for WebSocket message")
        else:
            return self.ws.receive()

    # -----------------------------------------------------------------------
    # Database State Inspection
    # -----------------------------------------------------------------------

    async def get_db_session_state(self, session_id: str | None = None) -> dict[str, Any] | None:
        """Query interview_sessions for the latest state of the session."""
        sid_str = session_id or self.session_id
        if not sid_str:
            raise ValueError("No session_id provided.")
        sid = UUID(sid_str)

        async with self.session_factory() as db:
            result = await db.execute(
                select(InterviewSession).where(InterviewSession.id == sid)
            )
            session = result.scalar_one_or_none()
            if not session:
                return None

            return {c.name: getattr(session, c.name) for c in session.__table__.columns}

    async def get_db_turns(self, session_id: str | None = None) -> list[dict[str, Any]]:
        """Query interview_turns for all committed turns of the session."""
        sid_str = session_id or self.session_id
        if not sid_str:
            raise ValueError("No session_id provided.")
        sid = UUID(sid_str)

        async with self.session_factory() as db:
            result = await db.execute(
                select(InterviewTurn)
                .where(InterviewTurn.session_id == sid)
                .order_by(InterviewTurn.turn_index.asc())
            )
            turns = result.scalars().all()
            return [{c.name: getattr(t, c.name) for c in t.__table__.columns} for t in turns]

    async def get_db_transcripts(self, session_id: str | None = None) -> list[dict[str, Any]]:
        """Query interview_transcripts for all committed transcripts of the session."""
        sid_str = session_id or self.session_id
        if not sid_str:
            raise ValueError("No session_id provided.")
        sid = UUID(sid_str)

        async with self.session_factory() as db:
            result = await db.execute(
                select(InterviewTranscript)
                .where(InterviewTranscript.session_id == sid)
                .order_by(InterviewTranscript.created_at.asc())
            )
            transcripts = result.scalars().all()
            return [{c.name: getattr(tr, c.name) for c in tr.__table__.columns} for tr in transcripts]
