"""Gemini Live S2S Client – async context manager wrapping the google-genai Live API."""

from __future__ import annotations

import asyncio
import logging
from collections.abc import AsyncIterator
from typing import Any

from google import genai
from google.genai import types

from app.ai.prompt_composer import build_live_system_instruction
from app.core.config import settings

logger = logging.getLogger(__name__)


class GeminiLiveSession:
    """Async context manager that connects to the Gemini Live API for voice S2S interviews.

    Usage::

        async with GeminiLiveSession(session_id, snapshot_data, has_cv, language) as live:
            await live.send_audio(chunk)
            async for event in live.receive():
                ...
    """

    def __init__(
        self,
        session_id: str,
        snapshot_data: dict[str, Any] | None,
        has_cv: bool,
        language: str = "flexible",
    ) -> None:
        self.session_id = session_id
        self.snapshot_data = snapshot_data
        self.has_cv = has_cv
        self.language = language

        api_key = (settings.gemini_api_key or "").strip()
        if not api_key:
            import os
            api_key = (os.getenv("GEMINI_API_KEY") or "").strip()

        if not api_key:
            raise ValueError(
                "GEMINI_API_KEY is not configured in interview-service/.env or environment. "
                "Please ensure GEMINI_API_KEY is set and restart the interview-service."
            )

        self._client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(api_version="v1alpha"),
        )
        self._system_instruction = build_live_system_instruction(snapshot_data, has_cv, language)
        self._model = getattr(settings, "gemini_live_model", "gemini-3.8-live")
        self._cm = None  # context manager from client.aio.live.connect
        self._session = None  # the live session object
        self._closed = False

    async def __aenter__(self) -> "GeminiLiveSession":
        self._closed = False
        lang_hints = ["vi-VN", "en-US"] if self.language in ("flexible", "vi") else ["en-US"]
        config = types.LiveConnectConfig(
            response_modalities=[types.Modality.AUDIO],
            system_instruction=types.Content(
                parts=[types.Part(text=self._system_instruction)]
            ),
            input_audio_transcription=types.AudioTranscriptionConfig(
                language_codes=lang_hints,
            ),
            output_audio_transcription=types.AudioTranscriptionConfig(),
        )
        self._cm = self._client.aio.live.connect(model=self._model, config=config)
        self._session = await self._cm.__aenter__()
        logger.info("Gemini Live session opened: session_id=%s model=%s", self.session_id, self._model)
        return self

    async def __aexit__(self, exc_type: Any, exc_val: Any, exc_tb: Any) -> None:
        self._closed = True
        if self._cm is not None:
            try:
                await self._cm.__aexit__(exc_type, exc_val, exc_tb)
            except Exception as exc:
                logger.warning("Error closing Gemini Live session %s: %s", self.session_id, exc)
        logger.info("Gemini Live session closed: session_id=%s", self.session_id)

    async def send_audio(self, chunk: bytes) -> None:
        """Forward a PCM 16kHz audio chunk to Gemini."""
        if self._session is None:
            raise RuntimeError("GeminiLiveSession is not active. Use as async context manager.")
        await self._session.send_realtime_input(
            audio=types.Blob(data=chunk, mime_type="audio/pcm;rate=16000")
        )

    async def send_text(self, text: str, end_of_turn: bool = True) -> None:
        """Forward candidate text or system kickoff to Gemini Live via client_content."""
        if self._session is None:
            raise RuntimeError("GeminiLiveSession is not active. Use as async context manager.")
        await self._session.send_client_content(
            turns=types.Content(
                role="user",
                parts=[types.Part(text=text)],
            ),
            turn_complete=end_of_turn,
        )

    async def send_audio_stream_end(self) -> None:
        """Signal end of candidate's audio turn (Hybrid VAD) and prompt Gemini response."""
        if self._session is None:
            raise RuntimeError("GeminiLiveSession is not active. Use as async context manager.")
        await self._session.send_realtime_input(audio_stream_end=True)
        await self._session.send_client_content(turn_complete=True)

    async def send_turn_complete(self) -> None:
        """Explicitly instruct Gemini Live to generate response on accumulated input."""
        if self._session is None:
            raise RuntimeError("GeminiLiveSession is not active. Use as async context manager.")
        await self._session.send_client_content(turn_complete=True)

    async def receive(self) -> AsyncIterator[Any]:
        """Yield raw Gemini Live response events continuously across all interview turns.

        Note: In google-genai, AsyncSession.receive() breaks out after each turn
        (turn_complete=True). To maintain an unbroken bidirectional live stream
        across the entire interview session, this loop continuously re-enters
        session.receive() as long as the session remains active.
        """
        if self._session is None:
            raise RuntimeError("GeminiLiveSession is not active. Use as async context manager.")
        while self._session is not None and not self._closed:
            try:
                async for response in self._session.receive():
                    yield response
            except (asyncio.CancelledError, GeneratorExit):
                break
            except Exception as exc:
                if self._closed:
                    break
                logger.warning(
                    "Receive iteration error in session %s: %s", self.session_id, exc
                )
                raise
