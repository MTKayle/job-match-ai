"""Comprehensive Unit and Integration Tests for STT Adapter & CascadedVoiceProvider (Milestone M2)."""

from __future__ import annotations

import asyncio
import time
import uuid
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from google.genai import types

from app.core.config import settings
from app.voice.adapters.stt.base import STTAdapter, TranscriptChunk
from app.voice.adapters.stt.gemini_transcribe import GeminiTranscribeLiveAdapter
from app.voice.base import SessionContext, VoiceEvent, VoiceEventType
from app.voice.providers.cascaded import CascadedVoiceProvider


# ===========================================================================
# 1. TestTranscriptChunk
# ===========================================================================

class TestTranscriptChunk:
    """Verifies TranscriptChunk dataclass defaults, fields, and behavior."""

    def test_transcript_chunk_creation_and_defaults(self) -> None:
        chunk = TranscriptChunk(text="chào bạn", is_final=False)
        assert chunk.text == "chào bạn"
        assert chunk.is_final is False
        assert chunk.confidence == 0.0
        assert chunk.language == ""
        assert chunk.timestamp_ms == 0

    def test_transcript_chunk_custom_values(self) -> None:
        chunk = TranscriptChunk(
            text="tôi có 3 năm kinh nghiệm",
            is_final=True,
            confidence=0.98,
            language="vi",
            timestamp_ms=1700000000123,
        )
        assert chunk.text == "tôi có 3 năm kinh nghiệm"
        assert chunk.is_final is True
        assert chunk.confidence == 0.98
        assert chunk.language == "vi"
        assert chunk.timestamp_ms == 1700000000123

    def test_transcript_chunk_dataclass_equality(self) -> None:
        c1 = TranscriptChunk(text="abc", is_final=True, confidence=1.0)
        c2 = TranscriptChunk(text="abc", is_final=True, confidence=1.0)
        c3 = TranscriptChunk(text="abc", is_final=False, confidence=1.0)
        assert c1 == c2
        assert c1 != c3


# ===========================================================================
# 2. TestSTTAdapterBaseContract
# ===========================================================================

class TestSTTAdapterBaseContract:
    """Verifies STTAdapter ABC enforcement, contract conformance, and re-exports."""

    def test_stt_adapter_cannot_be_instantiated_directly(self) -> None:
        with pytest.raises(TypeError):
            STTAdapter()  # type: ignore[abstract]

    def test_stt_adapter_subclass_must_implement_all_methods(self) -> None:
        class IncompleteAdapter(STTAdapter):
            model_name = "test-model"

        with pytest.raises(TypeError):
            IncompleteAdapter()  # type: ignore[abstract]

    def test_stt_adapter_concrete_mock_satisfies_contract(self) -> None:
        class ConcreteMockSTT(STTAdapter):
            model_name = "mock-stt"

            async def start_stream(
                self, language: str = "vi", language_hints: list[str] | None = None
            ):
                return self.receive_transcripts()

            async def send_audio(self, chunk: bytes) -> None:
                pass

            async def signal_speech_started(self) -> None:
                pass

            async def signal_speech_ended(self) -> None:
                pass

            async def receive_transcripts(self):
                if False:
                    yield TranscriptChunk("test", is_final=True)

            async def close(self) -> None:
                pass

        adapter = ConcreteMockSTT()
        assert adapter.model_name == "mock-stt"

    def test_backward_compatible_reexport_from_voice_base(self) -> None:
        from app.voice.base import STTAdapter as BaseSTTAdapter
        from app.voice.base import TranscriptChunk as BaseTranscriptChunk

        assert BaseSTTAdapter is STTAdapter
        assert BaseTranscriptChunk is TranscriptChunk

    def test_adapters_package_exports(self) -> None:
        from app.voice.adapters import (
            GeminiTranscribeLiveAdapter as AdapterPkgLiveAdapter,
            STTAdapter as AdapterPkgSTT,
            TranscriptChunk as AdapterPkgChunk,
        )
        from app.voice.adapters.stt import (
            GeminiTranscribeLiveAdapter as STTPkgLiveAdapter,
            STTAdapter as STTPkgSTT,
            TranscriptChunk as STTPkgChunk,
        )

        assert AdapterPkgSTT is STTAdapter
        assert AdapterPkgChunk is TranscriptChunk
        assert AdapterPkgLiveAdapter is GeminiTranscribeLiveAdapter
        assert STTPkgSTT is STTAdapter
        assert STTPkgChunk is TranscriptChunk
        assert STTPkgLiveAdapter is GeminiTranscribeLiveAdapter


# ===========================================================================
# 3. TestGeminiTranscribeLiveAdapter
# ===========================================================================

class TestGeminiTranscribeLiveAdapter:
    """Unit tests for GeminiTranscribeLiveAdapter using mocked Google GenAI Live client."""

    def _create_mock_live_session(self, receive_responses=None):
        mock_session = MagicMock()
        mock_session.send_realtime_input = AsyncMock()
        mock_session.send_client_content = AsyncMock()

        async def _gen_responses():
            if receive_responses:
                for resp in receive_responses:
                    yield resp

        mock_session.receive = MagicMock(side_effect=_gen_responses)

        mock_cm = MagicMock()
        mock_cm.__aenter__ = AsyncMock(return_value=mock_session)
        mock_cm.__aexit__ = AsyncMock(return_value=False)
        return mock_session, mock_cm

    @pytest.mark.asyncio
    async def test_init_defaults_and_custom_config(self) -> None:
        adapter = GeminiTranscribeLiveAdapter(
            model_name="custom-transcribe-model",
            api_key="test-api-key",
            stt_mode="verbatim",
            max_retries=5,
            initial_backoff=0.1,
        )
        assert adapter.model_name == "custom-transcribe-model"
        assert adapter._stt_mode == "verbatim"
        assert adapter.max_retries == 5
        assert adapter.initial_backoff == 0.1

    @pytest.mark.asyncio
    async def test_resolve_client_missing_api_key_raises_error(self) -> None:
        with patch.object(settings, "gemini_api_key", ""):
            with patch.dict("os.environ", {"GEMINI_API_KEY": ""}):
                adapter = GeminiTranscribeLiveAdapter(api_key="")
                with pytest.raises(ValueError) as excinfo:
                    adapter._resolve_client()
                assert "GEMINI_API_KEY is not configured" in str(excinfo.value)

    @pytest.mark.asyncio
    async def test_start_stream_connects_live_session_with_text_modality(self) -> None:
        mock_session, mock_cm = self._create_mock_live_session()
        mock_client = MagicMock()
        mock_client.aio.live.connect = MagicMock(return_value=mock_cm)

        adapter = GeminiTranscribeLiveAdapter(
            api_key="test-key",
            client_factory=lambda: mock_client,
        )

        stream = await adapter.start_stream(language_hints=["vi-VN", "en-US"])
        assert stream is not None

        mock_client.aio.live.connect.assert_called_once()
        call_kwargs = mock_client.aio.live.connect.call_args.kwargs
        assert call_kwargs["model"] == "gemini-3.5-transcribe-live"
        config = call_kwargs["config"]
        assert config.response_modalities == ["TEXT"]
        assert config.input_audio_transcription.language_codes == ["vi-VN", "en-US"]

        await adapter.close()

    @pytest.mark.asyncio
    async def test_start_stream_with_live_session_factory(self) -> None:
        mock_session, mock_cm = self._create_mock_live_session()
        session_factory = MagicMock(return_value=mock_cm)

        adapter = GeminiTranscribeLiveAdapter(
            api_key="test-key",
            live_session_factory=session_factory,
        )

        stream = await adapter.start_stream(language="vi")
        assert stream is not None
        session_factory.assert_called_once()
        call_kwargs = session_factory.call_args.kwargs
        assert call_kwargs["model"] == "gemini-3.5-transcribe-live"
        assert call_kwargs["config"].response_modalities == ["TEXT"]

        await adapter.close()

    @pytest.mark.asyncio
    async def test_send_audio_forwards_pcm_blob(self) -> None:
        mock_session, mock_cm = self._create_mock_live_session()
        mock_client = MagicMock()
        mock_client.aio.live.connect = MagicMock(return_value=mock_cm)

        adapter = GeminiTranscribeLiveAdapter(
            api_key="test-key",
            client_factory=lambda: mock_client,
        )
        await adapter.start_stream()

        test_pcm = b"\x01\x02\x03\x04"
        await adapter.send_audio(test_pcm)

        mock_session.send_realtime_input.assert_called_once()
        call_kw = mock_session.send_realtime_input.call_args.kwargs
        blob = call_kw.get("audio")
        assert blob is not None
        assert blob.data == test_pcm
        assert "audio/pcm" in blob.mime_type
        assert "16000" in blob.mime_type

        await adapter.close()

    @pytest.mark.asyncio
    async def test_signal_speech_started_and_ended(self) -> None:
        mock_session, mock_cm = self._create_mock_live_session()
        mock_client = MagicMock()
        mock_client.aio.live.connect = MagicMock(return_value=mock_cm)

        adapter = GeminiTranscribeLiveAdapter(
            api_key="test-key",
            client_factory=lambda: mock_client,
        )
        await adapter.start_stream()

        await adapter.signal_speech_started()
        assert adapter._is_speaking is True

        await adapter.signal_speech_ended()
        assert adapter._is_speaking is False

        mock_session.send_realtime_input.assert_called_with(audio_stream_end=True)
        mock_session.send_client_content.assert_called_with(turn_complete=True)
        await adapter.close()

    @pytest.mark.asyncio
    async def test_receive_transcripts_interim_partial_and_final(self) -> None:
        resp_partial = MagicMock()
        resp_partial.server_content.interim_input_transcription.text = "Xin chào"
        resp_partial.server_content.input_transcription = None

        resp_final = MagicMock()
        resp_final.server_content.interim_input_transcription = None
        resp_final.server_content.input_transcription.text = "Xin chào ban giám khảo"

        mock_session, mock_cm = self._create_mock_live_session(
            receive_responses=[resp_partial, resp_final]
        )
        mock_client = MagicMock()
        mock_client.aio.live.connect = MagicMock(return_value=mock_cm)

        adapter = GeminiTranscribeLiveAdapter(
            api_key="test-key",
            client_factory=lambda: mock_client,
        )
        stream = await adapter.start_stream()

        chunks = []
        async for chunk in stream:
            chunks.append(chunk)
            if chunk.is_final:
                break

        assert len(chunks) == 2
        assert chunks[0].text == "Xin chào"
        assert chunks[0].is_final is False
        assert chunks[0].confidence == 0.0

        assert chunks[1].text == "Xin chào ban giám khảo"
        assert chunks[1].is_final is True
        assert chunks[1].confidence == 1.0

        await adapter.close()

    @pytest.mark.asyncio
    async def test_exponential_backoff_retry_on_network_drop(self) -> None:
        call_count = 0
        mock_session_1 = MagicMock()
        mock_session_2 = MagicMock()

        async def _failing_receive():
            raise ConnectionResetError("Connection lost")
            yield  # generator

        resp_ok = MagicMock()
        resp_ok.server_content.input_transcription.text = "Khôi phục thành công"
        resp_ok.server_content.interim_input_transcription = None

        async def _ok_receive():
            yield resp_ok

        mock_session_1.receive = MagicMock(side_effect=_failing_receive)
        mock_session_2.receive = MagicMock(side_effect=_ok_receive)

        cm1 = MagicMock(__aenter__=AsyncMock(return_value=mock_session_1), __aexit__=AsyncMock())
        cm2 = MagicMock(__aenter__=AsyncMock(return_value=mock_session_2), __aexit__=AsyncMock())

        def _connect_side_effect(*args, **kwargs):
            nonlocal call_count
            call_count += 1
            return cm1 if call_count == 1 else cm2

        mock_client = MagicMock()
        mock_client.aio.live.connect = MagicMock(side_effect=_connect_side_effect)

        adapter = GeminiTranscribeLiveAdapter(
            api_key="test-key",
            client_factory=lambda: mock_client,
            initial_backoff=0.01,
            max_retries=3,
        )
        await adapter.start_stream()

        chunk = None
        async for item in adapter.receive_transcripts():
            chunk = item
            break

        assert chunk is not None
        assert chunk.text == "Khôi phục thành công"
        assert call_count >= 2
        await adapter.close()

    @pytest.mark.asyncio
    async def test_exhausted_retries_terminates_stream(self) -> None:
        mock_session = MagicMock()

        async def _continually_failing_receive():
            raise ConnectionResetError("Fatal disconnect")
            yield

        mock_session.receive = MagicMock(side_effect=_continually_failing_receive)
        cm = MagicMock(__aenter__=AsyncMock(return_value=mock_session), __aexit__=AsyncMock())
        mock_client = MagicMock()
        mock_client.aio.live.connect = MagicMock(return_value=cm)

        adapter = GeminiTranscribeLiveAdapter(
            api_key="test-key",
            client_factory=lambda: mock_client,
            initial_backoff=0.01,
            max_retries=2,
        )
        await adapter.start_stream()

        received = []
        async for item in adapter.receive_transcripts():
            received.append(item)

        assert len(received) == 0
        await adapter.close()

    @pytest.mark.asyncio
    async def test_stable_connection_resets_retry_counter_on_idle_drop(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        """Verify idle drops (e.g. 60s 1008 abort) after a stable connection do not exhaust retries."""
        drop_count = 0
        now = [1000.0]
        monkeypatch.setattr(
            "app.voice.adapters.stt.gemini_transcribe.time.monotonic",
            lambda: now[0],
        )

        def _make_session():
            mock_session = MagicMock()
            mock_session.send_realtime_input = AsyncMock()
            mock_session.send_client_content = AsyncMock()

            async def _receive():
                nonlocal drop_count
                drop_count += 1
                if drop_count <= 4:
                    # Simulate connection having been alive past the stability threshold
                    now[0] += 60.0
                    raise RuntimeError("1008 None. The operation was aborted.")
                resp = MagicMock()
                resp.server_content.interim_input_transcription = None
                resp.server_content.input_transcription.text = "Still alive after 4 idle drops"
                yield resp

            mock_session.receive = MagicMock(side_effect=_receive)
            cm = MagicMock(__aenter__=AsyncMock(return_value=mock_session), __aexit__=AsyncMock())
            return cm

        mock_client = MagicMock()
        mock_client.aio.live.connect = MagicMock(side_effect=lambda **kwargs: _make_session())

        adapter = GeminiTranscribeLiveAdapter(
            api_key="test-key",
            client_factory=lambda: mock_client,
            initial_backoff=0.005,
            max_retries=2,
        )
        await adapter.start_stream()

        chunk = None
        async for item in adapter.receive_transcripts():
            chunk = item
            break

        assert chunk is not None
        assert chunk.text == "Still alive after 4 idle drops"
        assert drop_count == 5
        await adapter.close()

    @pytest.mark.asyncio
    async def test_close_teardown_is_idempotent(self) -> None:
        mock_session, mock_cm = self._create_mock_live_session()
        mock_client = MagicMock()
        mock_client.aio.live.connect = MagicMock(return_value=mock_cm)

        adapter = GeminiTranscribeLiveAdapter(
            api_key="test-key",
            client_factory=lambda: mock_client,
        )
        await adapter.start_stream()

        await adapter.close()
        mock_cm.__aexit__.assert_called_once()

        # Repeated close should not raise
        await adapter.close()

    @pytest.mark.asyncio
    async def test_reset_stream_flushes_usage_after_receive_task_stops(self) -> None:
        mock_session, mock_cm = self._create_mock_live_session()
        mock_client = MagicMock()
        mock_client.aio.live.connect = MagicMock(return_value=mock_cm)

        adapter = GeminiTranscribeLiveAdapter(
            api_key="test-key",
            client_factory=lambda: mock_client,
        )
        adapter.set_billing_context(session_id="sess-stt-1")
        await adapter.start_stream()

        events_seen: list[str] = []
        orig_flush = adapter._flush_billing_usage

        def _spy_flush():
            events_seen.append(f"receive_task_none={adapter._receive_task is None}")
            orig_flush()

        adapter._flush_billing_usage = _spy_flush  # type: ignore[method-assign]
        await adapter.send_audio(b"\x01\x02" * 16000)

        await adapter.reset_stream()
        assert events_seen == ["receive_task_none=True"]
        await adapter.close()


# ===========================================================================
# 4. TestCascadedVoiceProviderIntegration
# ===========================================================================

class TestCascadedVoiceProviderIntegration:
    """Verifies CascadedVoiceProvider integration with STTAdapter and event dispatch."""

    def _create_mock_stt(self, chunks_to_yield=None):
        mock_stt = MagicMock(spec=STTAdapter)
        mock_stt.model_name = "mock-stt-adapter"
        mock_stt.start_stream = AsyncMock()
        mock_stt.send_audio = AsyncMock()
        mock_stt.signal_speech_started = AsyncMock()
        mock_stt.signal_speech_ended = AsyncMock()
        mock_stt.close = AsyncMock()

        async def _receive():
            if chunks_to_yield:
                for c in chunks_to_yield:
                    yield c

        mock_stt.receive_transcripts = MagicMock(side_effect=_receive)
        return mock_stt

    @pytest.mark.asyncio
    async def test_cascaded_provider_starts_session_with_mock_stt(self) -> None:
        mock_stt = self._create_mock_stt()
        provider = CascadedVoiceProvider(stt_adapter=mock_stt)

        ctx = SessionContext(
            session_id=uuid.uuid4(),
            language="vi",
            provider_config={"stt_model": "test-model"},
        )
        on_event = AsyncMock()

        await provider.start_session(ctx, on_event)
        mock_stt.start_stream.assert_called_once_with(language="vi", language_hints=["vi-VN", "en-US"])
        await provider.close_session()

    @pytest.mark.asyncio
    async def test_cascaded_provider_defaults_to_stt_factory(self) -> None:
        mock_stt = self._create_mock_stt()
        stt_factory = MagicMock(return_value=mock_stt)

        provider = CascadedVoiceProvider(stt_factory=stt_factory)
        ctx = SessionContext(
            session_id=uuid.uuid4(),
            language="en",
            provider_config={"stt_model": "custom-stt-model"},
        )
        await provider.start_session(ctx, AsyncMock())

        stt_factory.assert_called_once_with(model_name="custom-stt-model")
        mock_stt.start_stream.assert_called_once_with(language="en", language_hints=["en-US"])
        await provider.close_session()

    @pytest.mark.asyncio
    async def test_cascaded_provider_audio_forwarding(self) -> None:
        mock_stt = self._create_mock_stt()
        provider = CascadedVoiceProvider(stt_adapter=mock_stt)
        ctx = SessionContext(session_id=uuid.uuid4())
        await provider.start_session(ctx, AsyncMock())

        test_pcm = b"\x00\x01\x02\x03"
        await provider.handle_audio_chunk(test_pcm)
        mock_stt.send_audio.assert_called_once_with(test_pcm)

        await provider.close_session()

    @pytest.mark.asyncio
    async def test_cascaded_provider_speech_boundaries(self) -> None:
        mock_stt = self._create_mock_stt()
        provider = CascadedVoiceProvider(stt_adapter=mock_stt)
        ctx = SessionContext(session_id=uuid.uuid4())
        await provider.start_session(ctx, AsyncMock())

        await provider.handle_speech_started()
        mock_stt.signal_speech_started.assert_called_once()

        await provider.handle_speech_ended()
        mock_stt.signal_speech_ended.assert_called_once()

        await provider.close_session()

    @pytest.mark.asyncio
    async def test_cascaded_provider_emits_partial_and_final_events(self) -> None:
        chunks = [
            TranscriptChunk(text="tôi có", is_final=False, confidence=0.0, language="vi"),
            TranscriptChunk(text="tôi có kỹ năng Python", is_final=True, confidence=1.0, language="vi"),
        ]
        mock_stt = self._create_mock_stt(chunks_to_yield=chunks)
        provider = CascadedVoiceProvider(stt_adapter=mock_stt)

        events_received: list[VoiceEvent] = []
        done_event = asyncio.Event()

        async def _on_event(event: VoiceEvent) -> None:
            events_received.append(event)
            if event.type == VoiceEventType.CANDIDATE_TRANSCRIPT_FINAL:
                done_event.set()

        ctx = SessionContext(session_id=uuid.uuid4(), language="vi")
        await provider.start_session(ctx, _on_event)

        # Wait for both events to be processed
        await asyncio.wait_for(done_event.wait(), timeout=2.0)

        assert len(events_received) == 2

        # 1. Partial transcript event (<800ms)
        evt_partial = events_received[0]
        assert evt_partial.type == VoiceEventType.CANDIDATE_TRANSCRIPT_PARTIAL
        assert evt_partial.data["text"] == "tôi có"
        assert evt_partial.data["is_final"] is False
        assert evt_partial.data["confidence"] == 0.0

        # 2. Final transcript event
        evt_final = events_received[1]
        assert evt_final.type == VoiceEventType.CANDIDATE_TRANSCRIPT_FINAL
        assert evt_final.data["text"] == "tôi có kỹ năng Python"
        assert evt_final.data["is_final"] is True
        assert evt_final.data["confidence"] == 1.0

        await provider.close_session()

    @pytest.mark.asyncio
    async def test_cascaded_provider_interrupt_does_not_close_stt(self) -> None:
        mock_stt = self._create_mock_stt()
        provider = CascadedVoiceProvider(stt_adapter=mock_stt)
        ctx = SessionContext(session_id=uuid.uuid4())
        await provider.start_session(ctx, AsyncMock())

        await provider.interrupt("CANDIDATE_SPEECH_STARTED")
        mock_stt.close.assert_not_called()

        await provider.close_session()
        mock_stt.close.assert_called_once()

    @pytest.mark.asyncio
    async def test_cascaded_provider_close_session_cancels_task_and_closes_stt(self) -> None:
        mock_stt = self._create_mock_stt()
        provider = CascadedVoiceProvider(stt_adapter=mock_stt)
        ctx = SessionContext(session_id=uuid.uuid4())
        await provider.start_session(ctx, AsyncMock())

        task = provider._stt_task
        assert task is not None
        assert not task.done()

        await provider.close_session()
        assert task.done() or task.cancelled()
        mock_stt.close.assert_called_once()

    @pytest.mark.asyncio
    async def test_cascaded_provider_stt_stream_error_emits_error_event(self) -> None:
        mock_stt = MagicMock(spec=STTAdapter)
        mock_stt.start_stream = AsyncMock()
        mock_stt.close = AsyncMock()

        async def _failing_receive():
            raise RuntimeError("Fatal STT failure")
            yield

        mock_stt.receive_transcripts = MagicMock(side_effect=_failing_receive)
        provider = CascadedVoiceProvider(stt_adapter=mock_stt)

        error_event_received = asyncio.Event()
        received_events = []

        async def _on_event(event: VoiceEvent) -> None:
            received_events.append(event)
            if event.type == VoiceEventType.ERROR:
                error_event_received.set()

        ctx = SessionContext(session_id=uuid.uuid4())
        await provider.start_session(ctx, _on_event)

        await asyncio.wait_for(error_event_received.wait(), timeout=2.0)
        assert len(received_events) == 1
        assert received_events[0].type == VoiceEventType.ERROR
        assert "Fatal STT failure" in received_events[0].data["detail"]

        await provider.close_session()
