"""Speech-to-text adapters package."""

from app.voice.adapters.stt.base import STTAdapter, TranscriptChunk
from app.voice.adapters.stt.gemini_transcribe import GeminiTranscribeLiveAdapter

__all__ = ["STTAdapter", "TranscriptChunk", "GeminiTranscribeLiveAdapter"]
