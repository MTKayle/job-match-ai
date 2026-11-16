"""Cascaded Voice Provider (STT -> Orchestrator -> LLM -> TTS pipeline)."""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Awaitable, Callable
from typing import Any

from app.core.config import settings
from app.voice.adapters import create_llm, create_stt, create_tts
from app.voice.adapters.llm.base import LLMAdapter
from app.voice.adapters.stt.base import STTAdapter, TranscriptChunk
from app.voice.adapters.stt.gemini_transcribe import GeminiTranscribeLiveAdapter
from app.voice.adapters.tts.base import TTSAdapter
from app.voice.base import SessionContext, VoiceEvent, VoiceEventType, VoiceProvider
from app.voice.orchestrator import InterviewOrchestrator

logger = logging.getLogger(__name__)


class CascadedVoiceProvider(VoiceProvider):
    """Voice provider coordinating STT -> Orchestrator -> LLM -> TTS pipeline."""

    provider_name: str = "CASCADED"

    def __init__(
        self,
        stt_adapter: STTAdapter | None = None,
        llm_adapter: LLMAdapter | None = None,
        tts_adapter: TTSAdapter | None = None,
        stt_factory: Callable[..., STTAdapter] | None = None,
        llm_factory: Callable[..., LLMAdapter] | None = None,
        tts_factory: Callable[..., TTSAdapter] | None = None,
        orchestrator: InterviewOrchestrator | None = None,
        **kwargs: Any,
    ) -> None:
        self.kwargs = kwargs
        self.context: SessionContext | None = None
        self.on_event: Callable[[VoiceEvent], Awaitable[None]] | None = None

        self._stt: STTAdapter | None = stt_adapter
        self._llm: LLMAdapter | None = llm_adapter
        self._tts: TTSAdapter | None = tts_adapter

        self._stt_factory = stt_factory
        self._llm_factory = llm_factory
        self._tts_factory = tts_factory
        self._orchestrator: InterviewOrchestrator | None = orchestrator

        self._stt_task: asyncio.Task | None = None
        self._closed: bool = False

    @property
    def stt_adapter(self) -> STTAdapter | None:
        return self._stt

    @property
    def llm_adapter(self) -> LLMAdapter | None:
        return self._llm

    @property
    def tts_adapter(self) -> TTSAdapter | None:
        return self._tts

    @property
    def orchestrator(self) -> InterviewOrchestrator | None:
        return self._orchestrator

    @property
    def is_active(self) -> bool:
        """Return True if session is running and not closed."""
        return not self._closed and self._orchestrator is not None

    async def start_session(
        self,
        context: SessionContext,
        on_event: Callable[[VoiceEvent], Awaitable[None]] | None = None,
    ) -> None:
        """Initialize STT stream, LLM/TTS adapters, and InterviewOrchestrator."""
        self.context = context
        self.on_event = on_event
        self._closed = False

        # Resolve model configurations
        cfg = context.provider_config or {}
        stt_model = cfg.get("stt_model") or getattr(settings, "gemini_stt_model", "gemini-3.5-transcribe-live")
        llm_model = cfg.get("llm_model") or getattr(settings, "gemini_model", "gemini-3.5-flash-lite")
        tts_provider = cfg.get("tts_provider") or "edge-tts"

        # Initialize STT adapter
        if self._stt is None:
            if self._stt_factory is not None:
                self._stt = self._stt_factory(model_name=stt_model)
            else:
                self._stt = create_stt(model=stt_model)

        # Initialize LLM adapter
        if self._llm is None:
            if self._llm_factory is not None:
                self._llm = self._llm_factory(model_name=llm_model)
            else:
                self._llm = create_llm(model=llm_model)

        # Initialize TTS adapter
        if self._tts is None:
            if self._tts_factory is not None:
                self._tts = self._tts_factory(provider=tts_provider)
            else:
                self._tts = create_tts(provider=tts_provider)

        # Initialize Orchestrator
        if self._orchestrator is None:
            self._orchestrator = InterviewOrchestrator(
                context=context,
                on_event=on_event,
                llm_adapter=self._llm,
                tts_adapter=self._tts,
            )

        lang = getattr(context, "language", "vi") or "vi"
        lang_hints = ["vi-VN", "en-US"] if lang in ("flexible", "vi") else ["en-US"]
        await self._stt.start_stream(language=lang, language_hints=lang_hints)

        # Start background transcript processing loop
        if self.on_event is not None:
            self._stt_task = asyncio.create_task(self._process_stt_transcripts())

        logger.info(
            "CascadedVoiceProvider session started: session_id=%s stt=%s llm=%s tts=%s",
            context.session_id,
            stt_model,
            llm_model,
            tts_provider,
        )

        # If starting brand new interview, launch opening AI question
        if context.is_initial_start:
            await self._orchestrator.start_interview()

    async def handle_audio_chunk(self, chunk: bytes) -> None:
        """Forward raw candidate PCM audio chunk to STT adapter."""
        if self._closed or self._stt is None:
            return
        await self._stt.send_audio(chunk)

    async def handle_speech_started(self) -> None:
        """Candidate speech detected by frontend VAD — triggers barge-in if AI is active."""
        if self._closed:
            return

        # Trigger barge-in interrupt on active AI response
        if self._orchestrator is not None:
            await self._orchestrator.handle_interrupt("CANDIDATE_SPEECH_STARTED")

        if self._stt is not None:
            await self._stt.signal_speech_started()

    async def handle_speech_ended(self) -> None:
        """Candidate speech ended detected by frontend VAD."""
        if self._closed or self._stt is None:
            return
        await self._stt.signal_speech_ended()

    async def handle_text_input(self, text: str) -> None:
        """Process candidate text input submitted directly."""
        if self._closed or self._orchestrator is None:
            return
        await self._orchestrator.on_candidate_turn_complete(text)

    async def interrupt(self, reason: str = "CANDIDATE_SPEECH_STARTED") -> None:
        """Handle barge-in interrupt without disrupting STT capture."""
        logger.debug("CascadedVoiceProvider interrupt signaled: reason=%s", reason)
        if self._orchestrator is not None:
            await self._orchestrator.handle_interrupt(reason)

    async def complete_session(self) -> dict[str, Any] | None:
        """Finalize and evaluate complete interview session."""
        if self._orchestrator is not None:
            return await self._orchestrator.complete_interview()
        return None

    async def close_session(self) -> None:
        """Clean up background loops and release STT and TTS adapters."""
        if self._closed:
            return
        self._closed = True

        if self._stt_task is not None:
            self._stt_task.cancel()
            try:
                await self._stt_task
            except asyncio.CancelledError:
                pass
            self._stt_task = None

        if self._orchestrator is not None:
            await self._orchestrator.handle_interrupt("SESSION_CLOSED")

        if self._stt is not None:
            try:
                await self._stt.close()
            except Exception as exc:
                logger.warning("Error closing STT adapter in session: %s", exc)

        if self._tts is not None:
            try:
                await self._tts.close()
            except Exception as exc:
                logger.warning("Error closing TTS adapter in session: %s", exc)

        logger.info("CascadedVoiceProvider session closed.")

    async def _process_stt_transcripts(self) -> None:
        """Background worker yielding transcripts and driving Orchestrator on final turns."""
        if self._stt is None or self.on_event is None:
            return

        try:
            async for chunk in self._stt.receive_transcripts():
                if self._closed:
                    break

                event_type = (
                    VoiceEventType.CANDIDATE_TRANSCRIPT_FINAL
                    if chunk.is_final
                    else VoiceEventType.CANDIDATE_TRANSCRIPT_PARTIAL
                )
                event = VoiceEvent(
                    type=event_type,
                    data={
                        "text": chunk.text,
                        "confidence": chunk.confidence,
                        "is_final": chunk.is_final,
                        "language": chunk.language,
                        "timestamp_ms": chunk.timestamp_ms,
                    },
                )
                await self.on_event(event)

                # When candidate final speech is committed, drive next interview turn
                if chunk.is_final and chunk.text.strip() and self._orchestrator is not None:
                    asyncio.create_task(
                        self._orchestrator.on_candidate_turn_complete(chunk.text.strip())
                    )

        except asyncio.CancelledError:
            logger.debug("STT transcript loop cancelled.")
        except Exception as exc:
            logger.error("Error in STT transcript loop: %s", exc, exc_info=True)
            if self.on_event is not None and not self._closed:
                try:
                    await self.on_event(
                        VoiceEvent(
                            type=VoiceEventType.ERROR,
                            data={"code": 500, "detail": f"STT stream error: {exc}", "retryable": True},
                        )
                    )
                except Exception:
                    pass
