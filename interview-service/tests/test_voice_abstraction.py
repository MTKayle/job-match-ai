"""Unit tests for Voice Provider Abstraction, Factory, Stubs, and DB Models (Milestone 1)."""

from __future__ import annotations

import uuid
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.db.models import InterviewSession, InterviewTranscript, InterviewTurn
from app.voice.base import (
    AudioSegment,
    LLMAdapter,
    SessionContext,
    STTAdapter,
    TranscriptChunk,
    TTSAdapter,
    VoiceEvent,
    VoiceEventType,
    VoiceProvider,
)
from app.voice.factory import ProviderFactory
from app.voice.providers.cascaded import CascadedVoiceProvider
from app.voice.providers.live_s2s import LiveS2SProvider


class TestVoiceBaseContracts:
    """Verifies interface contracts, enums, dataclasses, and abstract class constraints."""

    def test_voice_event_types_enum_values_and_str_inheritance(self) -> None:
        """All Protocol v2 and legacy events exist and inherit from str."""
        required_types = [
            "CANDIDATE_TRANSCRIPT_PARTIAL",
            "CANDIDATE_TRANSCRIPT_FINAL",
            "AI_THINKING",
            "AI_TRANSCRIPT_SEGMENT",
            "AI_AUDIO_CHUNK",
            "AI_RESPONSE_COMPLETED",
            "AI_RESPONSE_INTERRUPTED",
            "SESSION_READY",
            "STATE_UPDATED",
            "SESSION_COMPLETED",
            "AI_TRANSCRIPT",
            "CANDIDATE_TRANSCRIPT",
            "INTERRUPT",
            "ERROR",
            "PING",
        ]
        for event_name in required_types:
            enum_val = getattr(VoiceEventType, event_name, None)
            assert enum_val is not None, f"VoiceEventType.{event_name} is missing"
            assert enum_val == event_name, f"VoiceEventType.{event_name} value mismatch"
            assert isinstance(enum_val, str)

    def test_voice_event_dataclass_defaults_and_serialization(self) -> None:
        """VoiceEvent initializes defaults and converts to dict correctly."""
        event = VoiceEvent(type=VoiceEventType.AI_THINKING)
        assert event.data == {}
        assert event.audio is None
        assert event.response_id is None
        assert event.segment_id is None
        assert event.to_dict() == {"type": "AI_THINKING"}
        assert event.payload == {}
        assert event.audio_chunk is None

        event_full = VoiceEvent(
            type=VoiceEventType.AI_TRANSCRIPT_SEGMENT,
            data={"text": "Xin chào"},
            audio=b"\x00\x01",
            response_id="resp-123",
            segment_id="seg-1",
        )
        dict_rep = event_full.to_dict()
        assert dict_rep["type"] == "AI_TRANSCRIPT_SEGMENT"
        assert dict_rep["text"] == "Xin chào"
        assert dict_rep["responseId"] == "resp-123"
        assert dict_rep["segmentId"] == "seg-1"
        assert event_full.payload == {"text": "Xin chào"}
        assert event_full.audio_chunk == b"\x00\x01"

    def test_session_context_dataclass_defaults(self) -> None:
        """SessionContext initializes required and optional fields correctly."""
        sid = uuid.uuid4()
        ctx = SessionContext(session_id=sid)
        assert ctx.session_id == sid
        assert ctx.snapshot_data is None
        assert ctx.has_cv is False
        assert ctx.language == "flexible"
        assert ctx.max_questions is None
        assert ctx.voice_config is None
        assert ctx.current_state == "INTRODUCTION"
        assert ctx.is_initial_start is False
        assert ctx.is_reconnect is False
        assert ctx.provider_config == {}
        assert ctx.required_skills == []
        assert ctx.db_session_id == sid

        ctx_str = SessionContext(session_id=str(sid))
        assert ctx_str.db_session_id == sid

    def test_audio_segment_and_transcript_chunk_dataclasses(self) -> None:
        """TranscriptChunk and AudioSegment initialize fields correctly."""
        chunk = TranscriptChunk(text="test text", is_final=True, confidence=0.95, language="vi")
        assert chunk.text == "test text"
        assert chunk.is_final is True
        assert chunk.confidence == 0.95
        assert chunk.language == "vi"

        segment = AudioSegment(
            segment_id="s1",
            text="chào bạn",
            audio_data=b"\x01\x02",
            sample_rate=24000,
            is_last=True,
        )
        assert segment.segment_id == "s1"
        assert segment.text == "chào bạn"
        assert segment.audio_data == b"\x01\x02"
        assert segment.sample_rate == 24000
        assert segment.is_last is True

    def test_cannot_instantiate_abstract_classes_directly(self) -> None:
        """Abstract base classes must raise TypeError when instantiated without implementing abstract methods."""
        with pytest.raises(TypeError):
            VoiceProvider()  # type: ignore[abstract]

        with pytest.raises(TypeError):
            STTAdapter()  # type: ignore[abstract]

        with pytest.raises(TypeError):
            LLMAdapter()  # type: ignore[abstract]

        with pytest.raises(TypeError):
            TTSAdapter()  # type: ignore[abstract]


class TestProviderFactory:
    """Verifies ProviderFactory dynamic registration, lookup, case folding, and error handling."""

    def setup_method(self) -> None:
        ProviderFactory.clear_registry()

    def teardown_method(self) -> None:
        ProviderFactory.clear_registry()

    def test_factory_resolves_default_providers(self) -> None:
        """Factory creates LiveS2SProvider and CascadedVoiceProvider instances."""
        provider_live = ProviderFactory.get_provider("LIVE_S2S")
        assert isinstance(provider_live, LiveS2SProvider)
        assert provider_live.provider_name == "LIVE_S2S"

        provider_cascaded = ProviderFactory.get_provider("CASCADED")
        assert isinstance(provider_cascaded, CascadedVoiceProvider)
        assert provider_cascaded.provider_name == "CASCADED"

    def test_factory_case_and_whitespace_insensitivity(self) -> None:
        """Provider lookups are case-insensitive and tolerate whitespace."""
        p1 = ProviderFactory.get_provider("  live_s2s  ")
        assert isinstance(p1, LiveS2SProvider)

        p2 = ProviderFactory.get_provider("cascaded")
        assert isinstance(p2, CascadedVoiceProvider)

    def test_factory_unknown_provider_raises_informative_value_error(self) -> None:
        """Looking up an unregistered provider raises ValueError detailing available options."""
        with pytest.raises(ValueError) as excinfo:
            ProviderFactory.get_provider("NON_EXISTENT_PROVIDER")
        err_msg = str(excinfo.value)
        assert "Unknown voice provider" in err_msg
        assert "NON_EXISTENT_PROVIDER" in err_msg
        assert "LIVE_S2S" in err_msg

    def test_factory_custom_registration_and_unregister(self) -> None:
        """Custom VoiceProvider implementations can be registered, listed, and unregistered."""
        class MockCustomProvider(VoiceProvider):
            provider_name = "MOCK_CUSTOM"
            async def start_session(self, context, on_event=None): pass
            async def handle_audio_chunk(self, chunk): pass
            async def handle_speech_started(self): pass
            async def handle_speech_ended(self): pass
            async def handle_text_input(self, text): pass
            async def interrupt(self, reason="CANDIDATE_SPEECH_STARTED"): pass
            async def close_session(self): pass

        ProviderFactory.register("CUSTOM_MOCK", MockCustomProvider)
        assert "CUSTOM_MOCK" in ProviderFactory.list_providers()

        instance = ProviderFactory.get_provider("custom_mock")
        assert isinstance(instance, MockCustomProvider)

        ProviderFactory.unregister("custom_mock")
        assert "CUSTOM_MOCK" not in ProviderFactory.list_providers()


class TestCascadedVoiceProviderStub:
    """Verifies that CascadedVoiceProvider conforms to VoiceProvider and coordinates STT in Milestone M2."""

    @pytest.mark.asyncio
    async def test_cascaded_provider_start_session_and_conformance(self) -> None:
        async def _empty_stream():
            if False:
                yield

        mock_stt = AsyncMock(spec=STTAdapter)
        mock_stt.start_stream = AsyncMock()
        mock_stt.receive_transcripts = MagicMock(side_effect=_empty_stream)
        mock_stt.close = AsyncMock()

        provider = CascadedVoiceProvider(stt_adapter=mock_stt)
        assert provider.provider_name == "CASCADED"

        ctx = SessionContext(session_id=uuid.uuid4())
        mock_cb = AsyncMock()

        await provider.start_session(ctx, mock_cb)
        mock_stt.start_stream.assert_called_once()
        await provider.close_session()

    @pytest.mark.asyncio
    async def test_cascaded_provider_text_input_supported(self) -> None:
        provider = CascadedVoiceProvider()
        # With session closed or orchestrator None, text input does not raise NotImplementedError
        await provider.handle_text_input("hello")


class TestLiveS2SProviderWrapper:
    """Verifies that LiveS2SProvider conforms to VoiceProvider and wraps GeminiLiveSession."""

    @pytest.mark.asyncio
    async def test_live_s2s_provider_conformance_and_forwarding(self) -> None:
        mock_stt = MagicMock()
        mock_stt.send_audio = AsyncMock()
        mock_stt.signal_speech_started = AsyncMock()
        mock_stt.signal_speech_ended = AsyncMock()
        mock_stt.close = AsyncMock()
        mock_stt.start_stream = AsyncMock()
        mock_stt.reset_stream = AsyncMock()

        provider = LiveS2SProvider(stt_adapter=mock_stt)
        assert provider.provider_name == "LIVE_S2S"

        ctx = SessionContext(
            session_id=uuid.uuid4(),
            snapshot_data={"test": 123},
            has_cv=True,
            language="vi",
        )
        mock_event_cb = AsyncMock()

        mock_gemini_session = MagicMock()
        mock_gemini_session.__aenter__ = AsyncMock(return_value=mock_gemini_session)
        mock_gemini_session.__aexit__ = AsyncMock()
        mock_gemini_session.send_audio = AsyncMock()
        mock_gemini_session.send_text = AsyncMock()
        mock_gemini_session.update_system_instruction = AsyncMock()
        mock_gemini_session.receive = MagicMock(return_value=AsyncMock())

        mock_tracker = MagicMock()
        mock_tracker.init_turn = AsyncMock()
        mock_tracker.on_candidate_transcript = AsyncMock()
        mock_tracker.flush_candidate_transcript = AsyncMock()
        mock_tracker.finalize_current_turn = AsyncMock()
        mock_tracker.flush_ai_transcript = AsyncMock()
        mock_tracker.has_candidate_answer = False
        mock_tracker.current_turn_id = None

        # Patch GeminiLiveSession and SessionTurnTracker
        with patch("app.voice.providers.live_s2s.GeminiLiveSession", return_value=mock_gemini_session), \
             patch("app.voice.providers.live_s2s.SessionTurnTracker", return_value=mock_tracker):
            await provider.start_session(ctx, mock_event_cb)
            assert provider.context == ctx

            # Verify audio forwarding to parallel STT
            test_chunk = b"\x01\x02\x03\x04"
            await provider.handle_audio_chunk(test_chunk)
            mock_stt.send_audio.assert_called_once_with(test_chunk)

            # Verify text forwarding
            await provider.handle_text_input("Chào AI")
            call_args, call_kwargs = mock_gemini_session.send_text.call_args
            assert "Chào AI" in call_args[0]
            assert call_kwargs.get("end_of_turn") is True

            # Verify candidate speech ended prompts Gemini
            provider._final_candidate_parts = ["Tôi", "sẵn", "sàng"]
            await provider.handle_speech_ended()
            mock_gemini_session.send_text.assert_called_with("Tôi sẵn sàng", end_of_turn=True)

            # Verify close
            await provider.close_session()
            mock_gemini_session.__aexit__.assert_called_once()


class TestDatabaseModelDefaults:
    """Verifies SQLAlchemy model defaults for voice provider columns."""

    def test_interview_session_voice_defaults(self) -> None:
        session = InterviewSession(
            candidate_id=uuid.uuid4(),
            job_id=uuid.uuid4(),
        )
        assert session.voice_provider == "LIVE_S2S"
        assert session.provider_config == {} or session.provider_config is not None

    def test_interview_transcript_defaults(self) -> None:
        transcript = InterviewTranscript(
            session_id=uuid.uuid4(),
            speaker="CANDIDATE",
            content="Hello",
        )
        assert transcript.transcript_status == "FINAL"
        assert transcript.response_id is None

    def test_interview_turn_defaults(self) -> None:
        turn = InterviewTurn(
            session_id=uuid.uuid4(),
            turn_index=1,
            stage="INTRODUCTION",
            question_text="Tell me about yourself",
        )
        assert turn.response_status == "COMPLETED"
        assert turn.response_id is None
