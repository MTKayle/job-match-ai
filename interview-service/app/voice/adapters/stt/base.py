"""Base interfaces and data structures for Speech-to-Text adapters."""

from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import AsyncIterator
from dataclasses import dataclass


@dataclass
class TranscriptChunk:
    """Speech-to-text transcript hypothesis emitted by an STT adapter."""

    text: str
    is_final: bool
    confidence: float = 0.0
    language: str = ""
    timestamp_ms: int = 0


class STTAdapter(ABC):
    """Abstract contract for Speech-to-Text streaming adapters."""

    model_name: str

    @abstractmethod
    async def start_stream(
        self,
        language: str = "vi",
        language_hints: list[str] | None = None,
    ) -> AsyncIterator[TranscriptChunk]:
        """Open a streaming connection to the STT provider and return transcript stream."""

    @abstractmethod
    async def send_audio(self, chunk: bytes) -> None:
        """Send a raw PCM audio chunk to the STT provider."""

    @abstractmethod
    async def signal_speech_started(self) -> None:
        """Signal speech activity start."""

    @abstractmethod
    async def signal_speech_ended(self) -> None:
        """Signal speech activity end."""

    @abstractmethod
    async def receive_transcripts(self) -> AsyncIterator[TranscriptChunk]:
        """Yield transcript chunks as they become available."""

    @abstractmethod
    async def close(self) -> None:
        """Close the STT connection and clean up resources."""
