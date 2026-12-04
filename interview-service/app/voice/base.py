"""Base interfaces, data structures, and event models for Voice Providers."""

from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import AsyncIterator, Awaitable, Callable
from dataclasses import dataclass, field
from enum import Enum
from typing import Any
from uuid import UUID


class VoiceEventType(str, Enum):
    """Event types supported by Voice Providers and WebSocket Gateway."""

    # Candidate transcript events (Protocol v2)
    CANDIDATE_TRANSCRIPT_PARTIAL = "CANDIDATE_TRANSCRIPT_PARTIAL"
    CANDIDATE_TRANSCRIPT_FINAL = "CANDIDATE_TRANSCRIPT_FINAL"

    # AI output events (Protocol v2)
    AI_THINKING = "AI_THINKING"
    AI_TRANSCRIPT_SEGMENT = "AI_TRANSCRIPT_SEGMENT"
    AI_AUDIO_CHUNK = "AI_AUDIO_CHUNK"
    AI_RESPONSE_COMPLETED = "AI_RESPONSE_COMPLETED"
    AI_RESPONSE_INTERRUPTED = "AI_RESPONSE_INTERRUPTED"

    # Session & State lifecycle events (Protocol v2)
    SESSION_READY = "SESSION_READY"
    STATE_UPDATED = "STATE_UPDATED"
    GEMINI_CONTEXT_UPDATED = "GEMINI_CONTEXT_UPDATED"
    SESSION_COMPLETED = "SESSION_COMPLETED"

    # Legacy & Compatibility events (LiveS2S)
    AI_TRANSCRIPT = "AI_TRANSCRIPT"
    CANDIDATE_TRANSCRIPT = "CANDIDATE_TRANSCRIPT"
    INTERRUPT = "INTERRUPT"
    ERROR = "ERROR"
    PING = "PING"


@dataclass
class VoiceEvent:
    """Standardized event emitted by Voice Providers to the WebSocket Gateway."""

    type: VoiceEventType | str
    data: dict[str, Any] = field(default_factory=dict)
    audio: bytes | None = None
    response_id: str | None = None
    segment_id: str | None = None

    @property
    def payload(self) -> dict[str, Any]:
        """Compatibility property for payload dict."""
        return self.data

    @property
    def audio_chunk(self) -> bytes | None:
        """Compatibility property for raw audio chunk."""
        return self.audio

    def to_dict(self) -> dict[str, Any]:
        """Convert event to a JSON-serializable dictionary."""
        event_type = self.type.value if isinstance(self.type, Enum) else str(self.type)
        payload: dict[str, Any] = {"type": event_type, **self.data}
        if self.response_id is not None and "responseId" not in payload and "response_id" not in payload:
            payload["responseId"] = self.response_id
        if self.segment_id is not None and "segmentId" not in payload and "segment_id" not in payload:
            payload["segmentId"] = self.segment_id
        return payload


@dataclass
class SessionContext:
    """Context metadata required to initialize a Voice Provider session."""

    session_id: UUID | str
    snapshot_data: dict[str, Any] | None = None
    has_cv: bool = False
    language: str = "flexible"
    max_questions: int | None = None
    voice_config: dict[str, Any] | None = None
    current_state: str = "INTRODUCTION"
    is_initial_start: bool = False
    is_reconnect: bool = False
    provider_config: dict[str, Any] = field(default_factory=dict)
    required_skills: list[str] = field(default_factory=list)
    current_question_number: int = 1
    turns_in_state: int = 0
    followups_in_state: int = 0
    history: list[dict[str, Any]] = field(default_factory=list)
    pending_question: str | None = None
    transcripts: list[dict[str, Any]] = field(default_factory=list)
    candidate_id: UUID | str | None = None
    job_id: UUID | str | None = None

    @property
    def db_session_id(self) -> UUID:
        """Return session_id as UUID."""
        if isinstance(self.session_id, UUID):
            return self.session_id
        return UUID(str(self.session_id))


class VoiceProvider(ABC):
    """Abstract Base Class for voice interview providers."""

    provider_name: str

    @abstractmethod
    async def start_session(
        self,
        context: SessionContext,
        on_event: Callable[[VoiceEvent], Awaitable[None]] | None = None,
    ) -> None:
        """Initialize provider resources, connections, and event dispatch callback."""

    @abstractmethod
    async def handle_audio_chunk(self, chunk: bytes) -> None:
        """Process an incoming candidate PCM 16kHz audio chunk."""

    @abstractmethod
    async def handle_speech_started(self) -> None:
        """Handle candidate speech onset signaled by VAD."""

    @abstractmethod
    async def handle_speech_ended(self) -> None:
        """Handle candidate speech cessation signaled by VAD."""

    @abstractmethod
    async def handle_text_input(self, text: str) -> None:
        """Process candidate text input submitted instead of or alongside speech."""

    @abstractmethod
    async def interrupt(self, reason: str = "CANDIDATE_SPEECH_STARTED") -> None:
        """Cancel the current AI response turn upon barge-in."""

    @abstractmethod
    async def close_session(self) -> None:
        """Clean up all provider tasks, connections, and memory buffers."""

    async def complete_session(self) -> dict[str, Any] | None:
        """Optionally evaluate and complete session on explicit COMPLETE request."""
        return None


# --- Model Adapter Contracts (re-exported for convenience) ---

from app.voice.adapters.llm.base import LLMAdapter
from app.voice.adapters.stt.base import STTAdapter, TranscriptChunk
from app.voice.adapters.tts.base import AudioSegment, TTSAdapter

__all__ = [
    "AudioSegment",
    "LLMAdapter",
    "STTAdapter",
    "SessionContext",
    "TTSAdapter",
    "TranscriptChunk",
    "VoiceEvent",
    "VoiceEventType",
    "VoiceProvider",
]

