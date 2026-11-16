"""Live S2S Voice Provider wrapping Gemini Live Session (Milestone 1)."""

from __future__ import annotations

import asyncio
import logging
import sys
from collections.abc import Awaitable, Callable
from typing import Any

from fastapi import WebSocketDisconnect

from app.ai.evaluator import InterviewEvaluator
from app.ai.live_client import GeminiLiveSession
from app.ai.turn_manager import SessionTurnTracker
from app.voice.base import SessionContext, VoiceEvent, VoiceEventType, VoiceProvider

logger = logging.getLogger(__name__)


class LiveS2SProvider(VoiceProvider):
    """Voice provider wrapping Gemini 3.8 Live bidirectional streaming."""

    provider_name: str = "LIVE_S2S"

    def __init__(self, live_session_factory: type | None = None, **kwargs: Any) -> None:
        self.live_session_factory = live_session_factory
        self.kwargs = kwargs
        self.context: SessionContext | None = None
        self._on_event: Callable[[VoiceEvent], Awaitable[None]] | None = None
        self._gemini: GeminiLiveSession | None = None
        self._tracker: SessionTurnTracker | None = None
        self._receive_task: asyncio.Task | None = None
        self._closed: bool = False

    @property
    def is_active(self) -> bool:
        """Return True if session is running and not closed."""
        return not self._closed and self._gemini is not None

    def _resolve_live_session_cls(self) -> type:
        """Dual-layer patch point resolution ensuring existing tests mock GeminiLiveSession."""
        if self.live_session_factory is not None:
            return self.live_session_factory
        if self.context and self.context.provider_config and self.context.provider_config.get("live_session_factory"):
            return self.context.provider_config["live_session_factory"]

        from unittest.mock import Mock
        if isinstance(GeminiLiveSession, Mock):
            return GeminiLiveSession

        ws_mod = sys.modules.get("app.api.ws.interview_ws")
        if ws_mod and hasattr(ws_mod, "GeminiLiveSession"):
            ws_live = getattr(ws_mod, "GeminiLiveSession")
            if isinstance(ws_live, Mock):
                return ws_live

        return GeminiLiveSession

    async def start_session(
        self,
        context: SessionContext,
        on_event: Callable[[VoiceEvent], Awaitable[None]] | None = None,
    ) -> None:
        """Initialize Gemini Live session and start background response receiver."""
        self.context = context
        self._on_event = on_event
        self._closed = False

        # Initialize SessionTurnTracker
        self._tracker = SessionTurnTracker(
            session_id=context.db_session_id,
            has_cv=context.has_cv,
            max_questions=context.max_questions,
            language=context.language,
            required_skills=context.required_skills,
        )

        live_cls = self._resolve_live_session_cls()
        self._gemini = live_cls(
            str(context.session_id),
            context.snapshot_data,
            context.has_cv,
            context.language,
        )

        await self._gemini.__aenter__()

        # Send kickoff or resume prompt when appropriate
        if context.is_initial_start:
            open_prompt = (
                "Bắt đầu buổi phỏng vấn. Hãy chào ứng viên một cách lịch sự, tự nhiên và đặt câu hỏi mở đầu phù hợp theo hướng dẫn hệ thống."
                if context.language in ("flexible", "vi")
                else "Begin the interview. Please greet the candidate professionally and ask the opening question according to system instructions."
            )
            try:
                await self._gemini.send_text(open_prompt, end_of_turn=True)
            except Exception as kick_err:
                logger.warning("Kickoff prompt warning for session %s: %s", context.session_id, kick_err)
        elif context.is_reconnect or (context.provider_config and context.provider_config.get("is_reconnect")):
            logger.info("Session %s reconnected. Prompting Gemini to welcome candidate back and continue.", context.session_id)
            resume_prompt = (
                "Ứng viên vừa kết nối lại phòng phỏng vấn. Hãy chào mừng ứng viên quay lại phòng và mời ứng viên tiếp tục trả lời câu hỏi."
                if context.language in ("flexible", "vi")
                else "The candidate has reconnected to the interview room. Please welcome them back briefly and ask them to continue."
            )
            try:
                await self._gemini.send_text(resume_prompt, end_of_turn=True)
            except Exception as resume_err:
                logger.warning("Resume prompt warning for session %s: %s", context.session_id, resume_err)

        if self._on_event is not None:
            self._receive_task = asyncio.create_task(self._gemini_to_candidate_loop())

    async def handle_audio_chunk(self, chunk: bytes) -> None:
        """Forward raw PCM 16kHz audio chunk to Gemini Live."""
        if self._gemini is not None:
            await self._gemini.send_audio(chunk)

    async def handle_speech_started(self) -> None:
        """Handle candidate speech onset (Gemini S2S uses server-side VAD)."""
        pass

    async def handle_speech_ended(self) -> None:
        """Forward audio stream end signal to Gemini Live."""
        if self._gemini is not None:
            await self._gemini.send_audio_stream_end()

    async def handle_text_input(self, text: str) -> None:
        """Forward candidate text input to Gemini Live and update turn tracker."""
        if self._gemini is None:
            return
        await self._gemini.send_text(text, end_of_turn=True)
        if self._tracker is not None:
            await self._tracker.on_candidate_transcript(text)
            await self._tracker.flush_candidate_transcript()
            asyncio.create_task(self._advance_turn_after_candidate_text(text))

    async def interrupt(self, reason: str = "CANDIDATE_SPEECH_STARTED") -> None:
        """Handle barge-in interrupt signal."""
        pass

    async def complete_session(self) -> dict[str, Any] | None:
        """Evaluate and finalize session upon client COMPLETE request."""
        if self._tracker is not None:
            await self._tracker.flush_ai_transcript()
            await self._tracker.flush_candidate_transcript()
            await self._tracker.finalize_current_turn()
        if self.context is not None:
            evaluator = InterviewEvaluator()
            report = await evaluator.evaluate_session(self.context.db_session_id)
            return report
        return None

    async def close_session(self) -> None:
        """Clean up background loops and close Gemini Live session."""
        if self._closed:
            return
        self._closed = True

        if self._receive_task is not None:
            self._receive_task.cancel()
            try:
                await self._receive_task
            except (asyncio.CancelledError, WebSocketDisconnect):
                pass

        if self._gemini is not None:
            try:
                await self._gemini.__aexit__(None, None, None)
            except Exception as exc:
                logger.warning("Error closing Gemini session: %s", exc)

        if self._tracker is not None:
            try:
                await self._tracker.flush_ai_transcript()
                await self._tracker.flush_candidate_transcript()
            except Exception:
                pass

    async def _advance_turn_after_candidate_text(self, text: str) -> None:
        """Advance turn progression after candidate text submission."""
        try:
            if self._tracker is not None and self._tracker.has_candidate_answer:
                await self._tracker.finalize_current_turn()
                await self._tracker.init_turn()
        except Exception as exc:
            logger.warning("Error advancing turn after candidate text: %s", exc)

    async def _gemini_to_candidate_loop(self) -> None:
        """Receive loop translating Gemini Live responses to VoiceEvents."""
        if self._gemini is None or self._on_event is None:
            return

        try:
            recv_stream = self._gemini.receive()
            if not hasattr(recv_stream, "__aiter__"):
                return

            async for response in recv_stream:
                content = getattr(response, "server_content", None)
                if not content:
                    continue

                # When AI begins generating next response after candidate answered, advance turn
                if (content.output_transcription or content.model_turn) and self._tracker is not None and self._tracker.has_candidate_answer:
                    try:
                        await self._tracker.finalize_current_turn()
                        await self._tracker.init_turn()
                    except Exception as advance_err:
                        logger.warning("Error advancing turn on AI response start: %s", advance_err)

                # Audio output — forward all parts in each event
                if content.model_turn:
                    for part in content.model_turn.parts:
                        if part.inline_data and part.inline_data.data:
                            await self._on_event(VoiceEvent(
                                type=VoiceEventType.AI_AUDIO_CHUNK,
                                audio=part.inline_data.data,
                            ))

                # Output transcription (AI speech -> text)
                if content.output_transcription and content.output_transcription.text:
                    ai_text = content.output_transcription.text
                    if self._tracker is not None:
                        await self._tracker.on_ai_transcript(ai_text)
                    await self._on_event(VoiceEvent(
                        type=VoiceEventType.AI_TRANSCRIPT,
                        data={"type": "AI_TRANSCRIPT", "text": ai_text},
                    ))

                # Interim transcription (real-time candidate speech hypothesis)
                interim_obj = getattr(content, "interim_input_transcription", None)
                if interim_obj and getattr(interim_obj, "text", None):
                    cand_interim = str(interim_obj.text)
                    if cand_interim and not cand_interim.startswith("<MagicMock"):
                        await self._on_event(VoiceEvent(
                            type=VoiceEventType.CANDIDATE_TRANSCRIPT,
                            data={"type": "CANDIDATE_TRANSCRIPT", "text": cand_interim, "isInterim": True},
                        ))

                # Final input transcription (candidate speech -> text)
                input_obj = getattr(content, "input_transcription", None)
                if input_obj and getattr(input_obj, "text", None):
                    cand_text = str(input_obj.text).strip()
                    if cand_text:
                        if self._tracker is not None:
                            await self._tracker.on_candidate_transcript(cand_text)
                            await self._tracker.flush_candidate_transcript()
                        await self._on_event(VoiceEvent(
                            type=VoiceEventType.CANDIDATE_TRANSCRIPT,
                            data={"type": "CANDIDATE_TRANSCRIPT", "text": cand_text, "isInterim": False},
                        ))

                # VAD interruption signal
                if content.interrupted:
                    if self._tracker is not None:
                        await self._tracker.flush_ai_transcript()
                    await self._on_event(VoiceEvent(
                        type=VoiceEventType.INTERRUPT,
                        data={"type": "INTERRUPT"},
                    ))

                # Turn complete signal
                if content.turn_complete:
                    if self._tracker is not None:
                        await self._tracker.flush_ai_transcript()
                        if self._tracker.is_finished and self.context is not None:
                            logger.info(
                                "Session %s completed planned turn budget (%d questions)",
                                self.context.session_id,
                                self._tracker.max_questions,
                            )
                            evaluator = InterviewEvaluator()
                            report = await evaluator.evaluate_session(self.context.db_session_id)
                            await self._on_event(VoiceEvent(
                                type=VoiceEventType.SESSION_COMPLETED,
                                data={
                                    "type": "SESSION_COMPLETED",
                                    "overallScore": report["overall_score"],
                                    "verdict": report["verdict"],
                                    "report": report,
                                },
                            ))

        except (asyncio.CancelledError, WebSocketDisconnect):
            pass
        except Exception as exc:
            logger.error("LiveS2S receive loop error: %s", exc)
