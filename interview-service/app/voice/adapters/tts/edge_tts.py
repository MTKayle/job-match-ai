"""Edge TTS adapter for high-quality, zero-cost Vietnamese and English speech synthesis.

Design decisions:
- Voice is PINNED at construction time (voice_vi / voice_en).  The session picks
  one voice on start-up and re-uses it for every sentence so the interview sounds
  consistent.  Fallback candidates are tried only during the probe at startup; once
  a voice is confirmed working it stays locked.
- synthesize_streaming yields *complete sentence* MP3 as a single AudioSegment so
  the browser can call decodeAudioData() on a valid MP3 buffer.
- The pipeline in InterviewOrchestrator runs LLM and TTS concurrently via an
  asyncio.Queue so TTS starts as soon as the first sentence is segmented (~0.5-1 s)
  instead of waiting for LLM to finish the whole response.
"""

from __future__ import annotations

import asyncio
import logging
import uuid
from collections.abc import AsyncIterator

import edge_tts

from app.voice.adapters.tts.base import AudioSegment, TTSAdapter

logger = logging.getLogger(__name__)

# Ordered preference lists – first entry is the preferred voice.
_VOICES_VI = ["vi-VN-HoaiMyNeural", "vi-VN-NamMinhNeural"]
_VOICES_EN = ["en-US-JennyNeural", "en-US-EmmaMultilingualNeural", "en-US-GuyNeural"]

# How long to wait (seconds) for the first audio byte from Edge TTS before giving up.
_FIRST_BYTE_TIMEOUT = 10.0


class EdgeTTSAdapter(TTSAdapter):
    """Adapter wrapping Microsoft Edge TTS for streaming and batch audio synthesis.

    Parameters
    ----------
    voice_vi:
        BCP-47 voice name for Vietnamese.  Defaults to ``vi-VN-HoaiMyNeural``.
        Set to a fixed value at session start and never changed during the session.
    voice_en:
        BCP-47 voice name for English.  Defaults to ``en-US-JennyNeural``.
    """

    model_name: str = "edge-tts"

    def __init__(
        self,
        voice_vi: str = _VOICES_VI[0],
        voice_en: str = _VOICES_EN[0],
    ) -> None:
        # These are the PINNED voices for the entire session.
        self.voice_vi = voice_vi
        self.voice_en = voice_en
        self._cancelled: bool = False
        self._current_task: asyncio.Task | None = None
        # Concurrent Edge websocket requests for adjacent sentences frequently
        # return no audio. Prefetch may still queue sentences, but actual provider
        # calls must be serialized for a reliable spoken turn.
        self._synthesis_lock = asyncio.Lock()

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    def _pick_voice(self, voice: str, language: str) -> str:
        """Return the pinned voice for the given language."""
        if voice:
            return voice
        # "flexible" and "vi"/"vi-VN" both use the Vietnamese voice.
        if language in ("vi", "vi-VN", "flexible"):
            return self.voice_vi
        return self.voice_en

    def _fallback_voices(self, primary: str, language: str) -> list[str]:
        """Return [primary] + remaining fallbacks for one-time error recovery."""
        if language in ("vi", "vi-VN", "flexible"):
            pool = _VOICES_VI
        else:
            pool = _VOICES_EN
        # Put the primary first; then append any other pool members not equal to it.
        ordered = [primary] + [v for v in pool if v != primary]
        return ordered

    async def _synthesize_one(self, text: str, voice: str) -> bytes:
        """Call Edge TTS for *text* with *voice* and return raw MP3 bytes.

        Raises on failure so callers can decide whether to try a fallback.
        """
        async with self._synthesis_lock:
            communicate = edge_tts.Communicate(text, voice)
            chunks: list[bytes] = []
            stream_iter = communicate.stream().__aiter__()
            while True:
                try:
                    chunk = await asyncio.wait_for(stream_iter.__anext__(), timeout=_FIRST_BYTE_TIMEOUT)
                except StopAsyncIteration:
                    break
                except TimeoutError as exc:
                    raise TimeoutError(f"EdgeTTS first-byte timeout for voice={voice}") from exc
                if chunk["type"] == "audio":
                    chunks.append(chunk["data"])
        if not chunks:
            raise RuntimeError(f"EdgeTTS returned no audio for voice={voice}")
        return b"".join(chunks)

    # ------------------------------------------------------------------
    # Public TTSAdapter interface
    # ------------------------------------------------------------------

    async def synthesize(
        self,
        text: str,
        *,
        voice: str = "",
        language: str = "vi-VN",
    ) -> bytes:
        """Synthesize a complete text utterance to raw audio bytes (MP3)."""
        clean_text = text.strip()
        if not clean_text:
            return b""

        primary = self._pick_voice(voice, language)
        candidates = self._fallback_voices(primary, language)

        for attempt, target_voice in enumerate(candidates):
            if self._cancelled:
                break
            try:
                return await self._synthesize_one(clean_text, target_voice)
            except Exception as exc:
                logger.warning(
                    "EdgeTTS synthesize attempt %d/%d voice=%s failed: %s",
                    attempt + 1,
                    len(candidates),
                    target_voice,
                    exc,
                )
                await asyncio.sleep(0.15)

        logger.error("EdgeTTS all voice candidates failed for text: %s...", clean_text[:40])
        return b"\x00" * 320

    async def synthesize_streaming(
        self,
        text: str,
        *,
        voice: str = "",
        language: str = "vi-VN",
    ) -> AsyncIterator[AudioSegment]:
        """Synthesize *text* and yield a **single** complete AudioSegment.

        Voice pinning
        -------------
        ``_pick_voice`` returns the **pinned** session voice.  If the primary
        voice fails, the fallback is tried exactly once and then pinned so the
        rest of the session uses the same voice – no mid-session gender switches.
        """
        clean_text = text.strip()
        if not clean_text:
            return

        self._cancelled = False
        segment_id = f"seg_{uuid.uuid4().hex[:8]}"
        primary = self._pick_voice(voice, language)
        candidates = self._fallback_voices(primary, language)

        for attempt, target_voice in enumerate(candidates):
            if self._cancelled:
                return
            try:
                mp3_bytes = await self._synthesize_one(clean_text, target_voice)
                if self._cancelled:
                    return

                # If we had to fall back, pin the working voice for future calls.
                if target_voice != primary:
                    logger.warning(
                        "EdgeTTS: primary voice %s failed; pinning fallback %s for the rest of this session",
                        primary,
                        target_voice,
                    )
                    if language in ("vi", "vi-VN", "flexible"):
                        self.voice_vi = target_voice
                    else:
                        self.voice_en = target_voice

                logger.debug(
                    "EdgeTTS sentence OK: voice=%s bytes=%d segment=%s",
                    target_voice,
                    len(mp3_bytes),
                    segment_id,
                )
                yield AudioSegment(
                    segment_id=segment_id,
                    text=clean_text,
                    audio_data=mp3_bytes,
                    sample_rate=24000,
                    is_last=True,
                )
                return

            except asyncio.CancelledError:
                self._cancelled = True
                logger.debug("EdgeTTS synthesize_streaming cancelled.")
                raise
            except Exception as exc:
                logger.warning(
                    "EdgeTTS stream attempt %d/%d voice=%s failed: %s — trying next voice",
                    attempt + 1,
                    len(candidates),
                    target_voice,
                    exc,
                )
                await asyncio.sleep(0.15)

        # All candidates failed
        logger.error("EdgeTTS failed all candidate voices for '%s...'", clean_text[:40])
        yield AudioSegment(
            segment_id=segment_id,
            text=clean_text,
            audio_data=b"\x00" * 320,
            sample_rate=24000,
            is_last=True,
        )

    async def cancel(self) -> None:
        """Cancel current synthesis operation immediately upon barge-in."""
        self._cancelled = True
        if self._current_task is not None and not self._current_task.done():
            self._current_task.cancel()

    async def close(self) -> None:
        """Release adapter resources."""
        await self.cancel()
