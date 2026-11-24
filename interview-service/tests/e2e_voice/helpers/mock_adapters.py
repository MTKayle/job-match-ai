"""Deterministic offline mock adapters for STT, LLM, and TTS providers.

Ensures E2E test runs remain completely offline, fast, sub-second,
and free from external cloud dependencies or API flakiness.
"""

from __future__ import annotations

import asyncio
import uuid
from collections.abc import AsyncIterator
from dataclasses import dataclass

from tests.e2e_voice.helpers.audio_fixtures import generate_pcm_sine


@dataclass
class TranscriptChunk:
    """Represents a speech-to-text transcript unit (partial or final)."""

    text: str
    is_final: bool
    start_ms: int = 0
    end_ms: int = 0
    confidence: float = 1.0


@dataclass
class AudioSegment:
    """Represents a synthesized text-to-speech PCM audio unit."""

    chunk: bytes
    response_id: str = ""
    segment_id: int = 0
    is_final: bool = False
    sample_rate: int = 24000


class MockSTTAdapter:
    """Deterministic offline stub for STT adapters (e.g. GeminiTranscribeLiveAdapter)."""

    def __init__(
        self,
        scripted_transcripts: list[str] | None = None,
        auto_emit_on_speech_end: bool = True,
    ) -> None:
        self.scripted_transcripts = list(scripted_transcripts or [
            "Tôi có hơn ba năm kinh nghiệm làm việc với Python và FastAPI.",
            "Trong dự án trước, tôi đã thiết kế kiến trúc microservices chịu tải cao.",
        ])
        self.auto_emit_on_speech_end = auto_emit_on_speech_end
        self.received_audio_chunks: list[bytes] = []
        self.speech_start_events: int = 0
        self.speech_end_events: int = 0
        self.is_closed: bool = False
        self._transcript_queue: asyncio.Queue[TranscriptChunk | None] = asyncio.Queue()
        self._turn_index: int = 0

    async def start_stream(self, language: str = "vi") -> AsyncIterator[TranscriptChunk]:
        """Stream transcript chunks as speech boundaries or audio chunks arrive."""
        while True:
            item = await self._transcript_queue.get()
            if item is None:
                break
            yield item

    async def send_audio(self, chunk: bytes) -> None:
        """Accept audio chunk and record transmission."""
        if self.is_closed:
            return
        self.received_audio_chunks.append(chunk)

    async def signal_speech_started(self) -> None:
        """Handle candidate speech start event."""
        self.speech_start_events += 1

    async def signal_speech_ended(self) -> None:
        """Handle candidate speech end event, producing partial then final transcript."""
        self.speech_end_events += 1
        if self.auto_emit_on_speech_end and not self.is_closed:
            transcript = self._get_next_transcript()
            words = transcript.split()
            # Emit partial transcript first
            if len(words) > 2:
                partial_text = " ".join(words[: len(words) // 2])
                await self._transcript_queue.put(
                    TranscriptChunk(text=partial_text, is_final=False, start_ms=0, end_ms=500)
                )
            # Emit final transcript
            await self._transcript_queue.put(
                TranscriptChunk(text=transcript, is_final=True, start_ms=0, end_ms=1200)
            )

    async def push_transcript(self, text: str, is_final: bool = True) -> None:
        """Manually inject a transcript chunk into the stream for deterministic testing."""
        await self._transcript_queue.put(
            TranscriptChunk(text=text, is_final=is_final, start_ms=0, end_ms=1000)
        )

    async def close(self) -> None:
        """Terminate the stream."""
        self.is_closed = True
        await self._transcript_queue.put(None)

    def _get_next_transcript(self) -> str:
        if self.scripted_transcripts:
            text = self.scripted_transcripts[self._turn_index % len(self.scripted_transcripts)]
            self._turn_index += 1
            return text
        return "Tôi hiểu yêu cầu và sẵn sàng trả lời."


class MockLLMAdapter:
    """Deterministic offline stub for LLM adapters (e.g. GeminiFlashLLMAdapter)."""

    def __init__(
        self,
        scripted_responses: list[str] | None = None,
        token_chunk_size: int = 3,
    ) -> None:
        self.scripted_responses = list(scripted_responses or [
            "Chào bạn. Rất vui được gặp bạn trong buổi phỏng vấn hôm nay. Bạn có thể giới thiệu về bản thân?",
            "Cảm ơn bạn. Bạn có thể chia sẻ sâu hơn về kinh nghiệm tối ưu hóa hiệu năng cơ sở dữ liệu?",
            "Tuyệt vời. Bạn đã từng xử lý trường hợp deadlock trong hệ thống phân tán như thế nào?",
        ])
        self.token_chunk_size = token_chunk_size
        self.generated_prompts: list[str] = []
        self._response_index: int = 0

    async def generate_stream(self, prompt: str, temperature: float = 0.7) -> AsyncIterator[str]:
        """Stream response tokens simulated from scripted responses."""
        self.generated_prompts.append(prompt)
        response_text = self._get_next_response()
        tokens = response_text.split(" ")

        for i in range(0, len(tokens), self.token_chunk_size):
            chunk = " ".join(tokens[i : i + self.token_chunk_size])
            if i + self.token_chunk_size < len(tokens):
                chunk += " "
            yield chunk
            await asyncio.sleep(0.001)  # Minimal async yield without wall-clock delay

    def _get_next_response(self) -> str:
        if self.scripted_responses:
            resp = self.scripted_responses[self._response_index % len(self.scripted_responses)]
            self._response_index += 1
            return resp
        return "Câu trả lời của bạn rất rõ ràng. Hãy tiếp tục với câu hỏi tiếp theo."


class MockTTSAdapter:
    """Deterministic offline stub for TTS adapters (e.g. EdgeTTSAdapter)."""

    def __init__(
        self,
        segment_duration_ms: int = 200,
        sample_rate: int = 24000,
    ) -> None:
        self.segment_duration_ms = segment_duration_ms
        self.sample_rate = sample_rate
        self.is_cancelled: bool = False
        self.cancel_count: int = 0
        self.synthesized_texts: list[str] = []

    async def synthesize_stream(
        self,
        text: str,
        voice: str = "vi-VN-HoaiMyNeural",
        language: str = "vi",
        response_id: str | None = None,
    ) -> AsyncIterator[AudioSegment]:
        """Stream synthetic 24kHz PCM audio chunks with instant cancellation support."""
        self.is_cancelled = False
        self.synthesized_texts.append(text)
        res_id = response_id or str(uuid.uuid4())

        # Generate 3 audio segments for the sentence
        total_segments = 3
        for seg_idx in range(total_segments):
            if self.is_cancelled:
                break

            chunk_bytes = generate_pcm_sine(
                duration_ms=self.segment_duration_ms,
                freq=300 + (seg_idx * 50),
                sample_rate=self.sample_rate,
            )
            is_final = (seg_idx == total_segments - 1)

            yield AudioSegment(
                chunk=chunk_bytes,
                response_id=res_id,
                segment_id=seg_idx,
                is_final=is_final,
                sample_rate=self.sample_rate,
            )
            await asyncio.sleep(0.001)

    async def cancel(self) -> None:
        """Immediately halt streaming synthesis on barge-in."""
        self.is_cancelled = True
        self.cancel_count += 1
