"""Text-to-Speech (TTS) Adapter Base Interface and Sentence Segmenter."""

from __future__ import annotations

import re
from abc import ABC, abstractmethod
from collections.abc import AsyncIterator
from dataclasses import dataclass


@dataclass
class AudioSegment:
    """Audio segment synthesized by a TTS adapter."""

    segment_id: str
    text: str
    audio_data: bytes
    sample_rate: int = 24000
    is_last: bool = False


class TTSAdapter(ABC):
    """Abstract contract for Text-to-Speech synthesis adapters."""

    model_name: str

    @abstractmethod
    async def synthesize_streaming(
        self,
        text: str,
        *,
        voice: str = "",
        language: str = "vi-VN",
    ) -> AsyncIterator[AudioSegment]:
        """Synthesize text into streaming audio segments."""

    async def synthesize(
        self,
        text: str,
        *,
        voice: str = "",
        language: str = "vi-VN",
    ) -> bytes:
        """Synthesize a complete text snippet into raw audio bytes."""
        chunks: list[bytes] = []
        async for seg in self.synthesize_streaming(text, voice=voice, language=language):
            chunks.append(seg.audio_data)
        return b"".join(chunks)

    @abstractmethod
    async def cancel(self) -> None:
        """Cancel ongoing speech synthesis upon barge-in."""

    @abstractmethod
    async def close(self) -> None:
        """Release TTS adapter resources."""


class SentenceSegmenter:
    """Segments an incremental stream of LLM tokens into complete sentences.

    Enables low-latency streaming TTS by dispatching complete clauses or sentences
    as soon as sentence boundary punctuation is encountered.
    """

    # Delimiters: period, question mark, exclamation mark, newline, semicolon
    _SENTENCE_END_RE = re.compile(r"([.?!;\n]+(?:\s+|$))")

    def __init__(self, min_sentence_len: int = 15) -> None:
        self.min_sentence_len = min_sentence_len
        self._buffer: str = ""

    def add_token(self, token: str) -> list[str]:
        """Append incoming token and return any completed sentences."""
        self._buffer += token
        completed: list[str] = []

        parts = self._SENTENCE_END_RE.split(self._buffer)
        # parts is [prefix, delimiter, prefix, delimiter, ..., trailing_remainder]
        if len(parts) >= 3:
            # Reconstruct completed sentences
            i = 0
            new_buffer = ""
            while i < len(parts) - 1:
                sentence = (parts[i] + parts[i + 1]).strip()
                if len(sentence) >= self.min_sentence_len or i + 2 == len(parts) - 1:
                    if sentence:
                        completed.append(sentence)
                else:
                    # Too short, merge with next part
                    if i + 2 < len(parts):
                        parts[i + 2] = sentence + " " + parts[i + 2]
                i += 2
            self._buffer = parts[-1].strip()

        return completed

    def flush(self) -> list[str]:
        """Flush any remaining buffered text as final sentence."""
        remaining = self._buffer.strip()
        self._buffer = ""
        if remaining:
            return [remaining]
        return []
