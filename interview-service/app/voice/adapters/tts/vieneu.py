"""Adapter for a locally hosted VieNeu-TTS OpenAI-compatible speech server.

VieNeu serves on-device Vietnamese speech at ``/v1/audio/speech``.  We request
16-bit mono PCM at 24 kHz, which is the native format expected by the existing
browser playback pipeline.  Unlike Edge TTS, no public cloud voice endpoint is
in the critical path and a session always uses one pinned preset voice.
"""

from __future__ import annotations

import asyncio
import logging
import time
import uuid
from collections.abc import Callable

import httpx

from app.core.config import settings
from app.voice.adapters.tts.base import AudioSegment, TTSAdapter

logger = logging.getLogger(__name__)


class VieNeuTTSAdapter(TTSAdapter):
    """Talk to a local VieNeu OpenAI-compatible speech service."""

    model_name = "vieneu-v3-turbo"

    def __init__(
        self,
        base_url: str | None = None,
        voice: str | None = None,
        timeout_seconds: float | None = None,
        client_factory: Callable[..., httpx.AsyncClient] | None = None,
    ) -> None:
        self.base_url = (base_url or settings.vieneu_tts_base_url).rstrip("/")
        self.voice = voice or settings.vieneu_tts_voice
        self.timeout_seconds = timeout_seconds or settings.vieneu_tts_timeout_seconds
        self._client_factory = client_factory or httpx.AsyncClient
        self._cancelled = False
        self._semaphore = asyncio.Semaphore(settings.vieneu_tts_max_concurrency)

    async def synthesize_streaming(
        self,
        text: str,
        *,
        voice: str = "",
        language: str = "vi-VN",
    ):
        clean_text = text.strip()
        if not clean_text:
            return

        self._cancelled = False
        segment_id = f"vieneu_{uuid.uuid4().hex[:8]}"
        payload = {
            "model": self.model_name,
            "voice": voice or self.voice,
            "input": clean_text,
            "response_format": "pcm",
            "sample_rate": 24000,
        }

        # Keep only one CPU stream active, but yield every PCM block immediately.
        # Buffering the whole HTTP response here made the browser wait for an
        # entire sentence before it could play anything (often 5–10 seconds).
        started_at = time.perf_counter()
        first_chunk_at: float | None = None
        previous_chunk_at: float | None = None
        max_chunk_gap_ms = 0.0
        total_bytes = 0
        chunk_count = 0
        logger.info("TTS VieNeu start: segment=%s chars=%d", segment_id, len(clean_text))
        async with self._semaphore:
            admitted_at = time.perf_counter()
            logger.info(
                "TTS VieNeu admitted: segment=%s queue_wait_ms=%.1f",
                segment_id,
                (admitted_at - started_at) * 1000,
            )
            try:
                async with self._client_factory(timeout=httpx.Timeout(self.timeout_seconds)) as client:
                    async with client.stream(
                        "POST", f"{self.base_url}/v1/audio/speech", json=payload
                    ) as response:
                        response.raise_for_status()
                        async for chunk in response.aiter_bytes():
                            if self._cancelled:
                                return
                            if chunk:
                                now = time.perf_counter()
                                if first_chunk_at is None:
                                    first_chunk_at = now
                                    logger.info(
                                        "TTS VieNeu first audio: segment=%s ttfa_ms=%.1f",
                                        segment_id,
                                        (first_chunk_at - started_at) * 1000,
                                    )
                                elif previous_chunk_at is not None:
                                    max_chunk_gap_ms = max(
                                        max_chunk_gap_ms, (now - previous_chunk_at) * 1000
                                    )
                                previous_chunk_at = now
                                total_bytes += len(chunk)
                                chunk_count += 1
                                yield AudioSegment(
                                    segment_id=segment_id,
                                    text=clean_text,
                                    audio_data=chunk,
                                    sample_rate=24000,
                                    is_last=False,
                                )
            except httpx.HTTPError as exc:
                logger.error("VieNeu TTS request failed (%s): %s", self.base_url, exc)
                return

        if not total_bytes or self._cancelled:
            logger.error("VieNeu TTS returned no audio for '%s...'", clean_text[:40])
            return
        logger.info(
            "TTS VieNeu completed: segment=%s bytes=%d chunks=%d total_ms=%.1f max_chunk_gap_ms=%.1f",
            segment_id,
            total_bytes,
            chunk_count,
            (time.perf_counter() - started_at) * 1000,
            max_chunk_gap_ms,
        )
        yield AudioSegment(
            segment_id=segment_id,
            text=clean_text,
            audio_data=b"",
            sample_rate=24000,
            is_last=True,
        )

    async def cancel(self) -> None:
        self._cancelled = True

    async def close(self) -> None:
        await self.cancel()
