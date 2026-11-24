"""E2E Voice testing helpers."""

from .audio_fixtures import (
    generate_paused_speech,
    generate_pcm_silence,
    generate_pcm_sine,
    generate_speech_simulation,
)
from .mock_adapters import (
    AudioSegment,
    MockLLMAdapter,
    MockSTTAdapter,
    MockTTSAdapter,
    TranscriptChunk,
)
from .opaque_client import OpaqueVoiceClient

__all__ = [
    "AudioSegment",
    "MockLLMAdapter",
    "MockSTTAdapter",
    "MockTTSAdapter",
    "OpaqueVoiceClient",
    "TranscriptChunk",
    "generate_paused_speech",
    "generate_pcm_silence",
    "generate_pcm_sine",
    "generate_speech_simulation",
]
