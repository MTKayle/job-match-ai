"""WebSocket endpoint for real-time AI mock interview sessions (Phase 3)."""

from __future__ import annotations

import asyncio
import json
import logging
import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.live_client import GeminiLiveSession
from app.api.ws.connection_manager import manager
from app.db.models import InterviewSession
from app.db.session import get_db_session

router = APIRouter()
logger = logging.getLogger(__name__)

# WebSocket close codes (outside HTTP range 1000-1015 — custom 4xxx)
_CODE_UNAUTHORIZED = 4401
_CODE_FORBIDDEN = 4403


async def _get_session(db: AsyncSession, session_id: uuid.UUID) -> InterviewSession | None:
    result = await db.execute(
        select(InterviewSession).where(InterviewSession.id == session_id)
    )
    return result.scalar_one_or_none()


@router.websocket("/interview/{session_id}")
async def interview_ws_endpoint(
    websocket: WebSocket,
    session_id: str,
    db: AsyncSession = Depends(get_db_session),
) -> None:
    """
    Real-time interview WebSocket.

    Query params:
      - token: short-lived session token issued by POST /internal/sessions

    Protocol (binary frames = PCM audio, text frames = JSON control messages):
      Client → Server binary:  raw PCM 16kHz audio chunks
      Client → Server text:    {"type": "AUDIO_STREAM_END"} | {"type": "DISCONNECT"}
      Server → Client binary:  raw PCM 24kHz audio (Gemini response)
      Server → Client text:    {"type": "AI_TRANSCRIPT"|"CANDIDATE_TRANSCRIPT"|"INTERRUPT"|"PING"|"ERROR", ...}
    """
    # --- 1. Parse session_id as UUID ---
    try:
        sid = uuid.UUID(session_id)
    except ValueError:
        await websocket.accept()
        await websocket.send_json({"type": "ERROR", "code": 404, "detail": "Invalid session ID format."})
        await websocket.close(code=_CODE_FORBIDDEN)
        return

    # --- 2. Load session from DB ---
    token = websocket.query_params.get("token", "")

    try:
        session = await _get_session(db, sid)

        if session is None:
            await websocket.accept()
            await websocket.send_json({"type": "ERROR", "code": 404, "detail": "Session not found."})
            await websocket.close(code=_CODE_FORBIDDEN)
            return

        # --- 3. Validate token ---
        now_utc = datetime.now(UTC)
        token_valid = (
            session.session_token is not None
            and session.session_token == token
            and session.token_expires_at is not None
            and session.token_expires_at.replace(tzinfo=UTC) > now_utc
        )
        if not token_valid:
            await websocket.accept()
            await websocket.send_json({"type": "ERROR", "code": 401, "detail": "Invalid or expired token."})
            await websocket.close(code=_CODE_UNAUTHORIZED)
            return

        # --- 4. Validate status ---
        if session.status not in ("PENDING", "ACTIVE"):
            await websocket.accept()
            await websocket.send_json(
                {"type": "ERROR", "code": 403, "detail": f"Session is {session.status}. Cannot connect."}
            )
            await websocket.close(code=_CODE_FORBIDDEN)
            return

        # --- 5. If PENDING → activate ---
        if session.status == "PENDING":
            await db.execute(
                update(InterviewSession)
                .where(InterviewSession.id == sid)
                .values(
                    status="ACTIVE",
                    started_at=now_utc,
                    current_state="INTRODUCTION",
                    updated_at=now_utc,
                )
            )
            await db.commit()
            await db.refresh(session)

        # Capture snapshot data before releasing DB session
        snapshot_data = session.snapshot_data
        has_cv = bool(session.cv_id)
        language = session.language or "flexible"

    except Exception as exc:
        logger.error("DB error during WS handshake for session %s: %s", session_id, exc)
        await websocket.accept()
        await websocket.send_json({"type": "ERROR", "code": 500, "detail": "Internal server error."})
        await websocket.close(code=_CODE_FORBIDDEN)
        return

    # --- 6. Accept WebSocket ---
    await websocket.accept()
    await manager.connect(session_id, websocket)
    logger.info("WS accepted: session=%s", session_id)

    # --- 7. Run bidirectional audio loop with Gemini Live ---
    try:
        async with GeminiLiveSession(session_id, snapshot_data, has_cv, language) as gemini:
            # Kick off opening interviewer greeting and question
            open_prompt = (
                "Bắt đầu buổi phỏng vấn. Hãy chào ứng viên một cách lịch sự, tự nhiên và đặt câu hỏi mở đầu phù hợp theo hướng dẫn hệ thống."
                if language in ("flexible", "vi")
                else "Begin the interview. Please greet the candidate professionally and ask the opening question according to system instructions."
            )
            try:
                await gemini.send_text(open_prompt, end_of_turn=True)
            except Exception as kick_err:
                logger.warning("Kickoff prompt warning for session %s: %s", session_id, kick_err)

            heartbeat_task = asyncio.create_task(
                manager.run_heartbeat(session_id, websocket, interval=30)
            )
            try:
                await asyncio.gather(
                    _candidate_to_gemini(session_id, websocket, gemini),
                    _gemini_to_candidate(session_id, websocket, gemini),
                )
            finally:
                heartbeat_task.cancel()
                try:
                    await heartbeat_task
                except asyncio.CancelledError:
                    pass
    except WebSocketDisconnect:
        logger.info("WS disconnected by client: session=%s", session_id)
    except Exception as exc:
        logger.error("WS session error for %s: %s", session_id, exc)
        try:
            await websocket.send_json({"type": "ERROR", "code": 500, "detail": str(exc)})
        except Exception:
            pass
    finally:
        await manager.disconnect(session_id)
        logger.info("WS cleanup complete: session=%s", session_id)


async def _candidate_to_gemini(
    session_id: str, websocket: WebSocket, gemini: GeminiLiveSession
) -> None:
    """Forward candidate audio/control messages → Gemini Live."""
    try:
        while True:
            msg = await websocket.receive()
            msg_type = msg.get("type")

            if msg_type == "websocket.disconnect":
                break

            if msg_type == "websocket.receive":
                raw_bytes = msg.get("bytes")
                raw_text = msg.get("text")

                if raw_bytes:
                    # Binary frame: raw PCM 16kHz audio chunk
                    await gemini.send_audio(raw_bytes)
                elif raw_text:
                    try:
                        data = json.loads(raw_text)
                        if isinstance(data, dict):
                            ctrl_type = data.get("type", "")
                            if ctrl_type == "AUDIO_STREAM_END":
                                await gemini.send_audio_stream_end()
                            elif ctrl_type == "DISCONNECT":
                                logger.info("Client requested DISCONNECT: session=%s", session_id)
                                break
                            elif ctrl_type == "TEXT":
                                text_content = data.get("text", "")
                                if text_content:
                                    await gemini.send_text(text_content, end_of_turn=True)
                            else:
                                logger.debug("Unknown control type '%s' from session %s", ctrl_type, session_id)
                        else:
                            await gemini.send_text(str(data), end_of_turn=True)
                    except (json.JSONDecodeError, TypeError):
                        # Candidate typed plain text directly in CLI (e.g. wscat)
                        cleaned_text = raw_text.strip()
                        if cleaned_text:
                            logger.info("Forwarding plain text from client %s to Gemini: %s", session_id, cleaned_text[:60])
                            await gemini.send_text(cleaned_text, end_of_turn=True)
    except WebSocketDisconnect:
        raise
    except asyncio.CancelledError:
        pass
    except Exception as exc:
        logger.error("candidate_to_gemini error for session %s: %s", session_id, exc)
        raise


async def _gemini_to_candidate(
    session_id: str, websocket: WebSocket, gemini: GeminiLiveSession
) -> None:
    """Forward Gemini Live events → candidate WebSocket."""
    try:
        async for response in gemini.receive():
            content = response.server_content
            if not content:
                continue

            # Audio output — forward ALL parts in each event
            if content.model_turn:
                for part in content.model_turn.parts:
                    if part.inline_data and part.inline_data.data:
                        await websocket.send_bytes(part.inline_data.data)

            # Output transcription (AI speech → text)
            if content.output_transcription and content.output_transcription.text:
                await websocket.send_json({
                    "type": "AI_TRANSCRIPT",
                    "text": content.output_transcription.text,
                })

            # Input transcription (candidate speech → text)
            if content.input_transcription and content.input_transcription.text:
                await websocket.send_json({
                    "type": "CANDIDATE_TRANSCRIPT",
                    "text": content.input_transcription.text,
                })

            # VAD interruption signal
            if content.interrupted:
                await websocket.send_json({"type": "INTERRUPT"})

    except WebSocketDisconnect:
        raise
    except asyncio.CancelledError:
        pass
    except Exception as exc:
        logger.error("gemini_to_candidate error for session %s: %s", session_id, exc)
        raise
