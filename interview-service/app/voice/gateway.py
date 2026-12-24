"""Voice Gateway managing WebSocket lifecycles, authentication, and routing."""

from __future__ import annotations

import asyncio
import json
import logging
import uuid
from datetime import UTC, datetime

from fastapi import WebSocket, WebSocketDisconnect
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.adapter import adapt_snapshot_data
from app.api.ws.connection_manager import manager
from app.db.models import InterviewSession, InterviewTranscript, InterviewTurn
from app.voice.base import SessionContext, VoiceEvent, VoiceEventType, VoiceProvider
from app.voice.factory import ProviderFactory

logger = logging.getLogger(__name__)

_CODE_UNAUTHORIZED = 4401
_CODE_FORBIDDEN = 4403


async def _get_session(db: AsyncSession, session_id: uuid.UUID) -> InterviewSession | None:
    result = await db.execute(
        select(InterviewSession).where(InterviewSession.id == session_id)
    )
    return result.scalar_one_or_none()


class VoiceGateway:
    """Manages WebSocket connection lifecycle, authentication, and delegates audio/events to VoiceProvider."""

    async def handle_connection(
        self,
        websocket: WebSocket,
        session_id: str,
        db: AsyncSession,
        live_session_factory: type | None = None,
    ) -> None:
        """Handle incoming WebSocket connection from handshake through termination."""
        # 1. Parse session_id as UUID
        try:
            sid = uuid.UUID(session_id)
        except ValueError:
            await websocket.accept()
            await websocket.send_json(
                {"type": "ERROR", "code": 404, "detail": "Invalid session ID format."}
            )
            await websocket.close(code=_CODE_FORBIDDEN)
            return

        # 2. Token auth and session status check
        token = websocket.query_params.get("token", "")
        try:
            session = await _get_session(db, sid)
            if session is None:
                await websocket.accept()
                await websocket.send_json(
                    {"type": "ERROR", "code": 404, "detail": "Session not found."}
                )
                await websocket.close(code=_CODE_FORBIDDEN)
                return

            now_utc = datetime.now(UTC)
            token_valid = (
                session.session_token is not None
                and session.session_token == token
                and session.token_expires_at is not None
                and session.token_expires_at.replace(tzinfo=UTC) > now_utc
            )
            if not token_valid:
                await websocket.accept()
                await websocket.send_json(
                    {"type": "ERROR", "code": 401, "detail": "Invalid or expired token."}
                )
                await websocket.close(code=_CODE_UNAUTHORIZED)
                return

            if session.status not in ("PENDING", "ACTIVE"):
                await websocket.accept()
                await websocket.send_json(
                    {
                        "type": "ERROR",
                        "code": 403,
                        "detail": f"Session is {session.status}. Cannot connect.",
                    }
                )
                await websocket.close(code=_CODE_FORBIDDEN)
                return

            # Activate session if PENDING
            is_initial_start = False
            is_reconnect = False
            history: list[dict[str, Any]] = []
            transcripts_payload: list[dict[str, Any]] = []
            pending_question: str | None = None
            current_q_num = 1

            if session.status == "PENDING":
                is_initial_start = True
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
            else:
                turns_stmt = (
                    select(InterviewTurn)
                    .where(InterviewTurn.session_id == sid)
                    .order_by(InterviewTurn.turn_index)
                )
                existing_turns = (await db.scalars(turns_stmt)).all()
                trans_stmt = (
                    select(InterviewTranscript)
                    .where(InterviewTranscript.session_id == sid)
                    .order_by(InterviewTranscript.created_at.asc())
                )
                existing_transcripts = (await db.scalars(trans_stmt)).all()
                transcripts_payload = [
                    {
                        "id": str(tr.id),
                        "speaker": tr.speaker,
                        "content": tr.content,
                        "created_at": tr.created_at.isoformat() if tr.created_at else None,
                        "start_time_ms": tr.start_time_ms,
                        "end_time_ms": tr.end_time_ms,
                    }
                    for tr in existing_transcripts
                    if (tr.content or "").strip()
                ]
                if not existing_turns:
                    is_initial_start = True
                else:
                    is_reconnect = True
                    last_turn = existing_turns[-1]
                    has_unanswered_last_turn = bool(
                        (last_turn.question_text or "").strip()
                        and not (last_turn.candidate_transcript or "").strip()
                    )
                    for t in existing_turns:
                        is_pending_turn = has_unanswered_last_turn and t.id == last_turn.id
                        if t.question_text and not is_pending_turn:
                            history.append({
                                "question": t.question_text,
                                "answer": t.candidate_transcript or "",
                                "stage": t.stage,
                            })
                    if has_unanswered_last_turn:
                        pending_question = (last_turn.question_text or "").strip()
                        current_q_num = max(1, int(last_turn.turn_index or 1))
                    else:
                        max_turn_idx = max((t.turn_index for t in existing_turns), default=0)
                        current_q_num = max(1, max_turn_idx + 1)

            snapshot_data = session.snapshot_data
            has_cv = bool(session.cv_id)
            language = session.language or "flexible"
            # Adaptive competency-driven interview: ignore any legacy fixed question-count cap
            max_questions = None
            voice_provider_name = getattr(session, "voice_provider", "LIVE_S2S") or "LIVE_S2S"
            provider_config = getattr(session, "provider_config", None) or {}
            turns_in_state = getattr(session, "turns_in_state", 0) or 0
            followups_in_state = getattr(session, "followups_in_state", 0) or 0

        except Exception as exc:
            logger.error("DB error during WS handshake for session %s: %s", session_id, exc)
            await websocket.accept()
            await websocket.send_json(
                {"type": "ERROR", "code": 500, "detail": "Internal server error."}
            )
            await websocket.close(code=_CODE_FORBIDDEN)
            return

        # 3. Accept WebSocket and register with manager
        await websocket.accept()
        superseded = await manager.connect(session_id, websocket)
        logger.info("WS accepted: session=%s provider=%s", session_id, voice_provider_name)

        # 4. Build session context & instantiate provider
        adapted_data = adapt_snapshot_data(snapshot_data)
        req_skills = adapted_data.get("jd_context", {}).get("required_skills", [])
        context = SessionContext(
            session_id=session_id,
            snapshot_data=snapshot_data,
            has_cv=has_cv,
            language=language,
            max_questions=max_questions,
            current_state=session.current_state or "INTRODUCTION",
            is_initial_start=is_initial_start,
            is_reconnect=is_reconnect,
            provider_config=provider_config,
            required_skills=req_skills,
            current_question_number=current_q_num,
            turns_in_state=turns_in_state,
            followups_in_state=followups_in_state,
            history=history,
            pending_question=pending_question,
            transcripts=transcripts_payload,
            candidate_id=session.candidate_id,
            job_id=session.job_id,
        )

        provider = ProviderFactory.get_provider(
            voice_provider_name,
            live_session_factory=live_session_factory,
        )

        # 5. Outbound event callback
        async def on_event(event: VoiceEvent) -> None:
            if not manager.is_current(session_id, websocket):
                return
            if event.audio:
                await websocket.send_bytes(event.audio)
            if event.type != VoiceEventType.AI_AUDIO_CHUNK:
                await websocket.send_json(event.to_dict())

        # 6. Start heartbeat and provider session
        heartbeat_task = asyncio.create_task(
            manager.run_heartbeat(session_id, websocket, interval=30)
        )

        async def run_session() -> None:
            if superseded.is_set():
                return
            await provider.start_session(context, on_event)
            if superseded.is_set():
                return
            active_objective = (
                getattr(provider, "current_objective", None)
                or (
                    provider.context_manager.current_objective
                    if getattr(provider, "context_manager", None) is not None
                    else None
                )
                or (
                    provider.orchestrator.current_objective
                    if getattr(provider, "orchestrator", None) is not None
                    else None
                )
            )
            # Emit SESSION_READY handshake so UI immediately updates provider badge, state, objective, and history
            await websocket.send_json({
                "type": "SESSION_READY",
                "provider": voice_provider_name,
                "state": getattr(provider, "current_state", None) or context.current_state,
                "objective": active_objective,
                "turn": context.current_question_number,
                "isReconnect": is_reconnect,
                "transcripts": transcripts_payload,
            })
            await self._client_message_loop(websocket, session_id, sid, provider)

        session_task = asyncio.create_task(run_session())
        superseded_task = asyncio.create_task(superseded.wait())
        try:
            await asyncio.wait(
                {session_task, superseded_task}, return_when=asyncio.FIRST_COMPLETED
            )
            if not superseded.is_set():
                await session_task
        except WebSocketDisconnect:
            logger.info("WS disconnected by client: session=%s", session_id)
        except Exception as exc:
            logger.error("WS session error for %s: %s", session_id, exc)
            try:
                await websocket.send_json({"type": "ERROR", "code": 500, "detail": str(exc)})
            except Exception:
                pass
            try:
                await websocket.close(code=4500, reason="Session error")
            except Exception:
                pass
        finally:
            session_task.cancel()
            superseded_task.cancel()
            await asyncio.gather(session_task, superseded_task, return_exceptions=True)
            heartbeat_task.cancel()
            try:
                await heartbeat_task
            except asyncio.CancelledError:
                pass
            try:
                await provider.close_session()
            finally:
                await manager.disconnect(session_id, websocket=websocket)
            logger.info("WS cleanup complete: session=%s", session_id)

    async def _client_message_loop(
        self,
        websocket: WebSocket,
        session_id: str,
        sid: uuid.UUID,
        provider: VoiceProvider,
    ) -> None:
        """Inbound client message loop forwarding audio and control messages to provider."""
        while True:
            msg = await websocket.receive()
            # A queued command (including COMPLETE) from the old tab must not run.
            if not manager.is_current(session_id, websocket):
                break
            msg_type = msg.get("type")

            if msg_type == "websocket.disconnect":
                break

            if msg_type == "websocket.receive":
                raw_bytes = msg.get("bytes")
                raw_text = msg.get("text")

                if raw_bytes:
                    await provider.handle_audio_chunk(raw_bytes)
                elif raw_text:
                    try:
                        data = json.loads(raw_text)
                        if isinstance(data, dict):
                            ctrl_type = data.get("type", "")
                            if ctrl_type in ("AUDIO_STREAM_END", "SPEECH_ENDED", "VAD_SPEECH_ENDED"):
                                logger.info(
                                    "Candidate ended audio stream for session %s", session_id
                                )
                                await provider.handle_speech_ended()
                            elif ctrl_type in ("SPEECH_STARTED", "VAD_SPEECH_STARTED"):
                                await provider.handle_speech_started()
                            elif ctrl_type == "INTERRUPT":
                                await provider.interrupt(
                                    data.get("reason", "CANDIDATE_SPEECH_STARTED")
                                )
                            elif ctrl_type == "COMPLETE":
                                logger.info("Client requested COMPLETE: session=%s", session_id)
                                report = await provider.complete_session()
                                if report:
                                    try:
                                        await websocket.send_json({
                                            "type": "SESSION_COMPLETED",
                                            "overallScore": report["overall_score"],
                                            "verdict": report["verdict"],
                                            "report": report,
                                        })
                                    except Exception:
                                        pass
                                break
                            elif ctrl_type == "DISCONNECT":
                                logger.info(
                                    "Client requested DISCONNECT: session=%s", session_id
                                )
                                break
                            elif ctrl_type == "TEXT":
                                text_content = data.get("text", "")
                                if text_content:
                                    await provider.handle_text_input(text_content)
                            elif ctrl_type == "PONG":
                                pass
                            else:
                                logger.debug(
                                    "Unknown control type '%s' from session %s",
                                    ctrl_type,
                                    session_id,
                                )
                        else:
                            await provider.handle_text_input(str(data))
                    except (json.JSONDecodeError, TypeError):
                        cleaned_text = raw_text.strip()
                        if cleaned_text:
                            logger.info(
                                "Forwarding plain text from client %s to provider: %s",
                                session_id,
                                cleaned_text[:60],
                            )
                            await provider.handle_text_input(cleaned_text)
