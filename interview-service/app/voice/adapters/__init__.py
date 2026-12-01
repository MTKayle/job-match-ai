"""Model Adapter Registry for STT, LLM, and TTS adapters."""

from __future__ import annotations

from typing import Any

from app.voice.adapters.llm.base import LLMAdapter
from app.voice.adapters.llm.gemini_flash import GeminiFlashLLMAdapter
from app.voice.adapters.stt.base import STTAdapter, TranscriptChunk
from app.voice.adapters.stt.gemini_transcribe import GeminiTranscribeLiveAdapter
from app.voice.adapters.tts.base import AudioSegment, SentenceSegmenter, TTSAdapter
from app.voice.adapters.tts.vieneu import VieNeuTTSAdapter

STT_REGISTRY: dict[str, type[STTAdapter]] = {
    "gemini-3.5-transcribe-live": GeminiTranscribeLiveAdapter,
}

LLM_REGISTRY: dict[str, type[LLMAdapter]] = {
    "gemini-3.5-flash-lite": GeminiFlashLLMAdapter,
    "gemini-2.5-flash": GeminiFlashLLMAdapter,
}

TTS_REGISTRY: dict[str, type[TTSAdapter]] = {
    "vieneu": VieNeuTTSAdapter,
}


def create_stt(model: str = "gemini-3.5-transcribe-live", **kwargs: Any) -> STTAdapter:
    cls = STT_REGISTRY.get(model)
    if not cls:
        raise ValueError(f"Unknown STT model: {model}. Available: {list(STT_REGISTRY)}")
    return cls(model_name=model, **kwargs)


def create_llm(model: str = "gemini-3.5-flash-lite", **kwargs: Any) -> LLMAdapter:
    cls = LLM_REGISTRY.get(model)
    if not cls:
        raise ValueError(f"Unknown LLM model: {model}. Available: {list(LLM_REGISTRY)}")
    return cls(model_name=model, **kwargs)


def create_tts(provider: str = "vieneu", **kwargs: Any) -> TTSAdapter:
    cls = TTS_REGISTRY.get(provider)
    if not cls:
        raise ValueError(f"Unknown TTS provider: {provider}. Available: {list(TTS_REGISTRY)}")
    return cls(**kwargs)


__all__ = [
    "STTAdapter",
    "TranscriptChunk",
    "GeminiTranscribeLiveAdapter",
    "LLMAdapter",
    "GeminiFlashLLMAdapter",
    "TTSAdapter",
    "AudioSegment",
    "SentenceSegmenter",
    "VieNeuTTSAdapter",
    "STT_REGISTRY",
    "LLM_REGISTRY",
    "TTS_REGISTRY",
    "create_stt",
    "create_llm",
    "create_tts",
]
