"""Gemini Live Speech-to-Text streaming adapter using Google GenAI SDK."""

from __future__ import annotations

import asyncio
import logging
import os
import time
from collections.abc import AsyncIterator
from typing import Any

from google import genai
from google.genai import types

from app.core.config import settings
from app.voice.adapters.stt.base import STTAdapter, TranscriptChunk

logger = logging.getLogger(__name__)


class GeminiTranscribeLiveAdapter(STTAdapter):
    """Real-time streaming Speech-to-Text adapter using Google GenAI Live API (gemini-3.5-transcribe-live)."""

    def __init__(
        self,
        model_name: str | None = None,
        api_key: str | None = None,
        stt_mode: str | None = None,
        custom_vocabulary: list[str] | None = None,
        adaptation_phrases: list[str] | None = None,
        system_instruction: str | None = None,
        client_factory: Any | None = None,
        live_session_factory: Any | None = None,
        max_retries: int = 3,
        initial_backoff: float = 0.5,
        backoff_multiplier: float = 2.0,
        max_backoff: float = 5.0,
    ) -> None:
        self.model_name = model_name or getattr(settings, "gemini_stt_model", "gemini-3.5-transcribe-live")
        self._stt_mode = (stt_mode or getattr(settings, "gemini_stt_mode", "smart")).lower()
        self._custom_vocabulary = custom_vocabulary
        self._adaptation_phrases = adaptation_phrases
        self._system_instruction = system_instruction
        self._api_key = (
            api_key
            or (settings.gemini_api_key or "").strip()
            or (os.getenv("GEMINI_API_KEY") or "").strip()
        )
        self._client_factory = client_factory
        self._live_session_factory = live_session_factory
        self.max_retries = max_retries
        self.initial_backoff = initial_backoff
        self.backoff_multiplier = backoff_multiplier
        self.max_backoff = max_backoff

        self._client: genai.Client | None = None
        self._cm: Any = None
        self._session: Any = None
        self._closed: bool = False
        self._is_speaking: bool = False
        self._queue: asyncio.Queue[TranscriptChunk | None] = asyncio.Queue()
        self._receive_task: asyncio.Task | None = None
        self._language: str = "vi"
        self._language_codes: list[str] = ["vi-VN", "en-US"]
        self._ready_event: asyncio.Event = asyncio.Event()
        self._connected_at: float = 0.0
        self._stable_connection_seconds: float = 15.0
        self._billing_session_id: str | None = None
        self._billing_candidate_id: str | None = None
        self._billing_job_id: str | None = None
        self._pcm_bytes_sent: int = 0
        self._stt_turn_seq: int = 0
        self._pending_usage_meta: Any | None = None
        self._turn_transcript_chars: int = 0

    def set_billing_context(
        self,
        *,
        session_id: Any,
        candidate_id: Any = None,
        job_id: Any = None,
    ) -> None:
        """Attach session & candidate identifiers for non-blocking billing telemetry."""
        self._billing_session_id = str(session_id) if session_id else None
        self._billing_candidate_id = str(candidate_id) if candidate_id else None
        self._billing_job_id = str(job_id) if job_id else None

    def _flush_billing_usage(self) -> None:
        """Schedule asynchronous billing telemetry for accumulated STT audio/usage without blocking."""
        if not self._billing_session_id:
            self._pcm_bytes_sent = 0
            self._pending_usage_meta = None
            self._turn_transcript_chars = 0
            return
        if self._pcm_bytes_sent <= 0 and self._pending_usage_meta is None:
            return

        dur_secs = int(round(self._pcm_bytes_sent / 32000.0)) if self._pcm_bytes_sent > 0 else 0
        if self._pcm_bytes_sent > 0 and dur_secs == 0:
            dur_secs = 1

        meta = self._pending_usage_meta
        out_chars = self._turn_transcript_chars
        self._pcm_bytes_sent = 0
        self._pending_usage_meta = None
        self._turn_transcript_chars = 0

        try:
            from app.services.usage_tracker import (
                dispatch_usage_async,
                extract_usage_metadata,
            )

            self._stt_turn_seq += 1
            entry = extract_usage_metadata(meta, self.model_name, duration_secs=dur_secs)
            if not entry:
                audio_tok = max(25, dur_secs * 25)
                est_out = max(4, out_chars // 4) if out_chars > 0 else 0
                entry = {
                    "modelId": self.model_name,
                    "inputTokens": audio_tok,
                    "outputTokens": est_out,
                    "cachedTokens": 0,
                    "thoughtsTokens": 0,
                    "audioInputTokens": audio_tok,
                    "audioOutputTokens": 0,
                    "toolUseTokens": 0,
                    "durationSecs": dur_secs,
                    "tokenSource": "ESTIMATED",
                }

            entry["featureKey"] = "INTERVIEW_STT"
            entry["sessionId"] = self._billing_session_id
            entry["candidateId"] = self._billing_candidate_id
            entry["jobId"] = self._billing_job_id
            entry["sessionRef"] = f"{self._billing_session_id}:stt:t{self._stt_turn_seq}"[:100]
            dispatch_usage_async(entry)
        except Exception:
            pass

    def _resolve_client(self) -> genai.Client:
        """Resolve Google GenAI client instance."""
        if self._client_factory is not None:
            return self._client_factory()
        if not self._api_key:
            raise ValueError(
                "GEMINI_API_KEY is not configured in interview-service/.env or environment. "
                "Please configure GEMINI_API_KEY to use GeminiTranscribeLiveAdapter."
            )
        return genai.Client(
            api_key=self._api_key,
            http_options=types.HttpOptions(api_version="v1alpha"),
        )

    async def _connect_session(self) -> None:
        """Establish bidirectional WebSocket connection to Gemini Live Transcribe with technical vocabulary."""
        transcription_config_kwargs: dict[str, Any] = {
            "language_codes": self._language_codes,
            "mode": self._stt_mode,
        }
        if self._custom_vocabulary:
            transcription_config_kwargs["custom_vocabulary"] = self._custom_vocabulary
        if self._adaptation_phrases:
            transcription_config_kwargs["adaptation_phrases"] = self._adaptation_phrases

        live_config_kwargs: dict[str, Any] = {
            "response_modalities": ["TEXT"],
            "input_audio_transcription": types.AudioTranscriptionConfig(**transcription_config_kwargs),
        }
        if self._system_instruction:
            live_config_kwargs["system_instruction"] = types.Content(
                parts=[types.Part(text=self._system_instruction)]
            )

        config = types.LiveConnectConfig(**live_config_kwargs)

        if self._live_session_factory is not None:
            self._cm = self._live_session_factory(model=self.model_name, config=config)
            self._session = await self._cm.__aenter__()
            self._connected_at = time.monotonic()
            self._ready_event.set()
            return

        if self._client is None:
            self._client = self._resolve_client()

        self._cm = self._client.aio.live.connect(model=self.model_name, config=config)
        self._session = await self._cm.__aenter__()
        self._connected_at = time.monotonic()
        self._ready_event.set()
        logger.info(
            "Gemini Live Transcribe session opened: model=%s mode=%s languages=%s",
            self.model_name,
            self._stt_mode,
            self._language_codes,
        )

    async def start_stream(
        self,
        language: str = "vi",
        language_hints: list[str] | None = None,
    ) -> AsyncIterator[TranscriptChunk]:
        """Open a streaming connection to Gemini Live and return transcript stream."""
        self._closed = False
        self._language = language
        self._ready_event.clear()

        if language_hints is not None:
            self._language_codes = language_hints
        elif language in ("flexible", "vi"):
            self._language_codes = ["vi-VN", "en-US"]
        else:
            self._language_codes = ["en-US"]

        await self._connect_session()
        self._receive_task = asyncio.create_task(self._session_receive_loop())
        return self.receive_transcripts()

    async def send_audio(self, chunk: bytes) -> None:
        """Forward raw PCM 16kHz audio chunk to Gemini Live."""
        if self._closed:
            return

        if self._session is None and not self._ready_event.is_set():
            try:
                await asyncio.wait_for(self._ready_event.wait(), timeout=3.0)
            except asyncio.TimeoutError:
                logger.warning("STT send_audio timed out waiting for connection ready")
                return

        if self._session is not None:
            self._pcm_bytes_sent += len(chunk)
            await self._session.send_realtime_input(
                audio=types.Blob(data=chunk, mime_type="audio/pcm;rate=16000")
            )

    async def signal_speech_started(self) -> None:
        """Signal candidate speech start detected by VAD."""
        self._is_speaking = True

    async def signal_speech_ended(self) -> None:
        """Signal candidate speech end for zero-latency Hybrid VAD finalization."""
        self._is_speaking = False
        if self._session is not None and not self._closed:
            await self._session.send_realtime_input(audio_stream_end=True)
            if hasattr(self._session, "send_client_content"):
                try:
                    await self._session.send_client_content(turn_complete=True)
                except Exception as exc:
                    logger.debug("Failed sending turn_complete on send_client_content: %s", exc)

    async def receive_transcripts(self) -> AsyncIterator[TranscriptChunk]:
        """Yield transcript chunks from the internal queue."""
        while not self._closed:
            chunk = await self._queue.get()
            if chunk is None:
                break
            yield chunk

    async def reset_stream(self) -> None:
        """Reset the streaming session between candidate turns to clear cumulative STT state."""
        if self._closed:
            return
        logger.info("Resetting STT session for next candidate turn...")
        self._ready_event.clear()

        # Stop the old receive iterator before closing its websocket and flushing usage
        # so any usage_metadata received before cancel is captured before fallback.
        current_task = asyncio.current_task()
        if (
            self._receive_task is not None
            and self._receive_task is not current_task
            and not self._receive_task.done()
        ):
            self._receive_task.cancel()
            try:
                await self._receive_task
            except asyncio.CancelledError:
                pass
        self._receive_task = None

        self._flush_billing_usage()

        # Drain pending queue
        while not self._queue.empty():
            try:
                self._queue.get_nowait()
            except asyncio.QueueEmpty:
                break

        # Close current context manager to force _session_receive_loop to re-open a fresh connection
        if self._cm is not None:
            try:
                await self._cm.__aexit__(None, None, None)
            except Exception as exc:
                logger.debug("Error resetting STT context manager: %s", exc)
            self._cm = None
            self._session = None

        # Reconnect immediately so audio sent at the start of the next answer is
        # not discarded while a lazy reconnect is in progress.
        await self._connect_session()
        self._receive_task = asyncio.create_task(self._session_receive_loop())

    async def close(self) -> None:
        """Release session connection and background loops."""
        if self._closed:
            return
        self._closed = True

        if self._receive_task is not None:
            self._receive_task.cancel()
            try:
                await self._receive_task
            except (asyncio.CancelledError, Exception):
                pass
            self._receive_task = None

        self._flush_billing_usage()

        await self._queue.put(None)

        if self._cm is not None:
            try:
                await self._cm.__aexit__(None, None, None)
            except Exception as exc:
                logger.warning("Error closing Gemini Transcribe session: %s", exc)
            self._cm = None
            self._session = None

    async def _session_receive_loop(self) -> None:
        """Background worker consuming transcripts from Gemini Live receive stream with retry backoff."""
        attempt = 0
        while not self._closed:
            try:
                if self._session is None:
                    await self._connect_session()

                async for response in self._session.receive():
                    if self._closed:
                        break
                    resp_usage = getattr(response, "usage_metadata", None)
                    if resp_usage is not None:
                        self._pending_usage_meta = resp_usage
                    content = getattr(response, "server_content", None)
                    if not content:
                        continue

                    now_ms = int(time.time() * 1000)

                    # 1. Speculative / Interim transcript hypothesis (partial)
                    interim = getattr(content, "interim_input_transcription", None)
                    interim_text = None
                    if interim:
                        if hasattr(interim, "text"):
                            interim_text = str(interim.text).strip()
                        elif isinstance(interim, str):
                            interim_text = interim.strip()
                    if interim_text:
                        await self._queue.put(
                            TranscriptChunk(
                                text=interim_text,
                                is_final=False,
                                confidence=0.0,
                                language=self._language,
                                timestamp_ms=now_ms,
                            )
                        )

                    # 2. Finalized transcript (final)
                    final = getattr(content, "input_transcription", None)
                    final_text = None
                    if final:
                        if hasattr(final, "text"):
                            final_text = str(final.text).strip()
                        elif isinstance(final, str):
                            final_text = final.strip()
                    if final_text:
                        self._turn_transcript_chars += len(final_text)
                        await self._queue.put(
                            TranscriptChunk(
                                text=final_text,
                                is_final=True,
                                confidence=1.0,
                                language=self._language,
                                timestamp_ms=now_ms,
                            )
                        )

                # Reset retry attempt on clean turn completion
                attempt = 0
                await asyncio.sleep(0)

            except (asyncio.CancelledError, GeneratorExit):
                break
            except Exception as exc:
                if self._closed:
                    break
                # If the stream stayed alive past the stability threshold (e.g. a 60s
                # server idle timeout like 1008), treat this drop as a fresh reconnect
                # instead of counting it toward consecutive startup failures.
                if (
                    self._connected_at > 0.0
                    and (time.monotonic() - self._connected_at) >= self._stable_connection_seconds
                ):
                    attempt = 0
                attempt += 1
                if attempt > self.max_retries:
                    logger.error("STT connection exhausted retries: %s", exc)
                    await self._queue.put(None)
                    break

                backoff = min(
                    self.initial_backoff * (self.backoff_multiplier ** (attempt - 1)),
                    self.max_backoff,
                )
                logger.warning(
                    "STT stream dropped (%s). Retrying (%d/%d) in %.2fs...",
                    exc,
                    attempt,
                    self.max_retries,
                    backoff,
                )
                if self._cm is not None:
                    try:
                        await self._cm.__aexit__(None, None, None)
                    except Exception:
                        pass
                    self._cm = None
                self._session = None
                self._ready_event.clear()
                await asyncio.sleep(backoff)
