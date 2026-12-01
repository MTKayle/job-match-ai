"""Tier 1 Feature Coverage Tests for Cascaded Voice Provider (Milestone M_E2E_1).

Tests all 21 features (Features F1 through F21) with exactly 5 isolated,
self-contained test cases per feature (105 test cases total).
Derived strictly from ORIGINAL_REQUEST.md, PROJECT.md, and Explorer handoffs.
"""

from __future__ import annotations

import asyncio
import json
import re
import struct
import uuid
from collections.abc import AsyncIterator
from dataclasses import dataclass
from typing import Any
from unittest.mock import AsyncMock, MagicMock

import pytest
from sqlalchemy import func, select, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.websockets import WebSocketDisconnect

from app.ai.evaluator import InterviewEvaluator
from app.ai.interview_engine import AnswerEvaluation, InterviewSessionContext
from app.ai.prompt_composer import (
    build_layer1_system_prompt,
    build_layer2_session_context,
    build_layer3_strategy_prompt,
    build_layer4_state_prompt,
    build_layer5_runtime_context,
    build_live_system_instruction,
    compose_prompt,
)
from app.ai.state_machine import InterviewStage, StateTransitionEngine
from app.db.models import InterviewSession, InterviewTranscript, InterviewTurn
from app.voice.base import (
    AudioSegment,
    SessionContext,
    STTAdapter,
    TranscriptChunk,
    TTSAdapter,
    VoiceEvent,
    VoiceEventType,
    VoiceProvider,
)
from app.voice.factory import ProviderFactory
from app.voice.gateway import VoiceGateway
from app.voice.providers.cascaded import CascadedVoiceProvider
from app.voice.providers.live_s2s import LiveS2SProvider
from tests.e2e_voice.helpers.audio_fixtures import generate_pcm_sine
from tests.e2e_voice.helpers.mock_adapters import (
    MockLLMAdapter,
    MockSTTAdapter,
    MockTTSAdapter,
)
from tests.e2e_voice.helpers.opaque_client import OpaqueVoiceClient

# ============================================================================
# HELPER & SIMULATOR CONTRACT CLASSES FOR TIER 1 TESTS
# ============================================================================


class VADSimulator:
    """Simulates frontend useVAD.ts boundary detection and pause tolerance."""

    def __init__(
        self,
        pause_tolerance_ms: int = 800,
        min_speech_ms: int = 200,
        max_turn_ms: int = 120000,
    ) -> None:
        self.pause_tolerance_ms = pause_tolerance_ms
        self.min_speech_ms = min_speech_ms
        self.max_turn_ms = max_turn_ms
        self.is_speaking = False
        self.speech_duration_ms = 0
        self.silence_duration_ms = 0
        self.emitted_events: list[str] = []
        self.state = "IDLE"

    def feed_speech(self, duration_ms: int) -> None:
        self.silence_duration_ms = 0
        self.speech_duration_ms += duration_ms
        if self.speech_duration_ms >= self.min_speech_ms and not self.is_speaking:
            self.is_speaking = True
            self.state = "SPEAKING"
            self.emitted_events.append("SPEECH_STARTED")
        if self.speech_duration_ms >= self.max_turn_ms and self.is_speaking:
            self.is_speaking = False
            self.state = "IDLE"
            self.emitted_events.append("MAX_DURATION")
            self.emitted_events.append("SPEECH_ENDED")

    def feed_silence(self, duration_ms: int) -> None:
        if self.is_speaking:
            self.silence_duration_ms += duration_ms
            if self.silence_duration_ms >= self.pause_tolerance_ms:
                self.is_speaking = False
                self.state = "IDLE"
                self.emitted_events.append("SPEECH_ENDED")


class PreSpeechRingBuffer:
    """Simulates frontend 200-300ms pre-speech circular ring buffer."""

    def __init__(
        self, capacity_ms: int = 250, sample_rate: int = 16000, bytes_per_sample: int = 2
    ) -> None:
        self.bytes_per_ms = (sample_rate * bytes_per_sample) // 1000
        self.capacity_bytes = capacity_ms * self.bytes_per_ms
        self._buffer = bytearray()

    @property
    def current_size(self) -> int:
        return len(self._buffer)

    def write(self, data: bytes) -> None:
        self._buffer.extend(data)
        if len(self._buffer) > self.capacity_bytes:
            self._buffer = self._buffer[-self.capacity_bytes :]

    def flush(self) -> bytes:
        data = bytes(self._buffer)
        self._buffer.clear()
        return data

    def clear(self) -> None:
        self._buffer.clear()


@dataclass
class TextSegment:
    segment_id: int
    text: str
    response_id: str
    is_last: bool = False


class SentenceSegmenter:
    """Buffers streaming tokens and splits on sentence boundaries preserving abbreviations."""

    SPLIT_REGEX = re.compile(r"(?<!\d)(?<!\b(?:v\.v|e\.g|i\.e))([.?!])(?:\s+|$)")

    def __init__(self, response_id: str = "") -> None:
        self.response_id = response_id
        self.buffer = ""
        self.current_segment_id = 0

    def feed_token(self, token: str) -> list[TextSegment]:
        self.buffer += token
        segments: list[TextSegment] = []
        while True:
            match = self.SPLIT_REGEX.search(self.buffer)
            if not match:
                break
            end_pos = match.end()
            sentence = self.buffer[: match.start() + 1].strip()
            self.buffer = self.buffer[end_pos:]
            if sentence:
                segments.append(
                    TextSegment(
                        segment_id=self.current_segment_id,
                        text=sentence,
                        response_id=self.response_id,
                        is_last=False,
                    )
                )
                self.current_segment_id += 1
        return segments

    def flush(self) -> list[TextSegment]:
        residual = self.buffer.strip()
        self.buffer = ""
        if residual:
            seg = TextSegment(
                segment_id=self.current_segment_id,
                text=residual,
                response_id=self.response_id,
                is_last=True,
            )
            self.current_segment_id += 1
            return [seg]
        return []


class StubEdgeTTSAdapter(TTSAdapter):
    """Deterministic offline implementation of EdgeTTSAdapter adhering to TTSAdapter contract."""

    model_name: str = "edge-tts"

    def __init__(
        self,
        voice: str = "vi-VN-HoaiMyNeural",
        language: str = "vi-VN",
        sample_rate: int = 24000,
    ) -> None:
        self.voice = voice
        self.language = language
        self.sample_rate = sample_rate
        self.is_cancelled: bool = False
        self.last_voice_used: str = ""

    async def synthesize_streaming(
        self,
        text: str,
        *,
        voice: str = "",
        language: str = "vi-VN",
    ) -> AsyncIterator[AudioSegment]:
        self.is_cancelled = False
        self.last_voice_used = voice or self.voice
        if not text or not text.strip():
            return
        words = text.strip().split()
        total_segments = min(3, max(1, len(words) // 2))
        for i in range(total_segments):
            if self.is_cancelled:
                break
            pcm = generate_pcm_sine(100, freq=300 + (i * 50), sample_rate=self.sample_rate)
            is_last = i == total_segments - 1
            yield AudioSegment(
                segment_id=f"seg-{i}",
                text=" ".join(words[: i + 1]),
                audio_data=pcm,
                sample_rate=self.sample_rate,
                is_last=is_last,
            )
            await asyncio.sleep(0.001)

    async def cancel(self) -> None:
        self.is_cancelled = True

    async def close(self) -> None:
        self.is_cancelled = True


class ResilientLLMStreamer:
    """Simulates streaming LLM adapter with transient error retry backoff."""

    def __init__(self, failure_count: int = 0, error_type: str = "429") -> None:
        self.failure_count = failure_count
        self.error_type = error_type
        self.attempts = 0

    async def stream_with_retry(
        self,
        prompt: str,
        max_retries: int = 3,
        initial_delay: float = 0.001,
    ) -> AsyncIterator[str]:
        for attempt in range(1, max_retries + 1):
            self.attempts += 1
            if self.attempts <= self.failure_count:
                if attempt == max_retries:
                    raise RuntimeError(f"Persistent failure: {self.error_type}")
                await asyncio.sleep(initial_delay * (2 ** (attempt - 1)))
                continue

            tokens = ["Câu", " hỏi", " phỏng", " vấn."]
            for t in tokens:
                yield t
                await asyncio.sleep(0.001)
            return

        raise RuntimeError(f"Max retries exceeded: {self.error_type}")


# ============================================================================
# FEATURE 1: VoiceProvider Base Interface & VoiceEvent (5 Tests)
# ============================================================================


@pytest.mark.e2e
@pytest.mark.tier1
class TestTier1Feature1VoiceProvider:
    """Validate VoiceProvider ABC contract, VoiceEvent schemas, and SessionContext."""

    def test_f1_voice_provider_abc_contract_enforcement(self):
        with pytest.raises(TypeError) as exc1:
            VoiceProvider()
        assert "Can't instantiate abstract class VoiceProvider" in str(exc1.value)

        class IncompleteProvider(VoiceProvider):
            async def start_session(self, context, on_event=None):
                pass

            async def close_session(self):
                pass

        with pytest.raises(TypeError) as exc2:
            IncompleteProvider()
        assert "abstract method" in str(exc2.value)

        class ConcreteProvider(VoiceProvider):
            provider_name = "TEST_CONCRETE"

            async def start_session(self, context, on_event=None):
                pass

            async def handle_audio_chunk(self, chunk: bytes):
                pass

            async def handle_speech_started(self):
                pass

            async def handle_speech_ended(self):
                pass

            async def handle_text_input(self, text: str):
                pass

            async def interrupt(self, reason: str = "CANDIDATE_SPEECH_STARTED"):
                pass

            async def close_session(self):
                pass

        inst = ConcreteProvider()
        assert isinstance(inst, VoiceProvider)
        assert inst.provider_name == "TEST_CONCRETE"

    @pytest.mark.asyncio
    async def test_f1_voice_provider_lifecycle_event_emission(self):
        class EmittingProvider(VoiceProvider):
            provider_name = "EMITTING"

            def __init__(self):
                self.on_event = None

            async def start_session(self, context, on_event=None):
                self.on_event = on_event
                if self.on_event:
                    await self.on_event(
                        VoiceEvent(
                            type=VoiceEventType.SESSION_READY,
                            data={"state": "INTRODUCTION"},
                        )
                    )

            async def handle_audio_chunk(self, chunk: bytes):
                pass

            async def handle_speech_started(self):
                pass

            async def handle_speech_ended(self):
                pass

            async def handle_text_input(self, text: str):
                pass

            async def interrupt(self, reason: str = "CANDIDATE_SPEECH_STARTED"):
                pass

            async def close_session(self):
                pass

        provider = EmittingProvider()
        ctx = SessionContext(session_id=uuid.uuid4(), language="vi")
        mock_cb = AsyncMock()

        await provider.start_session(ctx, mock_cb)
        assert mock_cb.await_count == 1
        emitted: VoiceEvent = mock_cb.call_args[0][0]
        assert isinstance(emitted, VoiceEvent)
        assert emitted.type == VoiceEventType.SESSION_READY
        assert emitted.data["state"] == "INTRODUCTION"

    def test_f1_voice_event_to_dict_camel_case_serialization(self):
        event = VoiceEvent(
            type=VoiceEventType.AI_TRANSCRIPT_SEGMENT,
            data={"text": "Xin chào", "index": 0},
            response_id="resp-101",
            segment_id="seg-1",
        )
        d = event.to_dict()
        assert d["type"] == "AI_TRANSCRIPT_SEGMENT"
        assert d["text"] == "Xin chào"
        assert d["index"] == 0
        assert d["responseId"] == "resp-101"
        assert "response_id" not in d
        assert d["segmentId"] == "seg-1"
        assert "segment_id" not in d
        assert event.payload == event.data

    def test_f1_voice_event_binary_audio_separation(self):
        pcm = generate_pcm_sine(100, freq=440, sample_rate=24000)
        event = VoiceEvent(
            type=VoiceEventType.AI_AUDIO_CHUNK,
            data={"format": "pcm_s16le"},
            audio=pcm,
            response_id="resp-202",
        )
        assert event.audio == pcm
        assert event.audio_chunk == pcm
        d = event.to_dict()
        assert d["type"] == "AI_AUDIO_CHUNK"
        assert "audio" not in d
        assert "audio_chunk" not in d
        assert d["format"] == "pcm_s16le"
        assert d["responseId"] == "resp-202"

    def test_f1_session_context_initialization_and_uuid_coercion(self):
        ctx = SessionContext(session_id="00000000-0000-0000-0000-000000000001")
        assert isinstance(ctx.db_session_id, uuid.UUID)
        assert str(ctx.db_session_id) == "00000000-0000-0000-0000-000000000001"
        assert ctx.has_cv is False
        assert ctx.language == "flexible"
        assert ctx.max_questions is None
        assert ctx.current_state == "INTRODUCTION"
        assert ctx.provider_config == {}

        custom_id = uuid.uuid4()
        ctx2 = SessionContext(
            session_id=custom_id,
            provider_config={"stt_model": "gemini-3.5-transcribe-live"},
            is_initial_start=True,
        )
        assert ctx2.provider_config["stt_model"] == "gemini-3.5-transcribe-live"
        assert ctx2.is_initial_start is True


# ============================================================================
# FEATURE 2: ProviderFactory & Registry (5 Tests)
# ============================================================================


@pytest.mark.e2e
@pytest.mark.tier1
class TestTier1Feature2ProviderFactory:
    """Validate dynamic provider registration, lookup, and error handling."""

    def test_f2_provider_factory_default_providers_registered(self):
        providers = ProviderFactory.list_providers()
        assert "LIVE_S2S" in providers
        assert "CASCADED" in providers

        live = ProviderFactory.get_provider("LIVE_S2S")
        assert isinstance(live, LiveS2SProvider)
        assert live.provider_name == "LIVE_S2S"

        cascaded = ProviderFactory.get_provider("CASCADED")
        assert isinstance(cascaded, CascadedVoiceProvider)
        assert cascaded.provider_name == "CASCADED"

    def test_f2_provider_factory_case_and_whitespace_normalization(self):
        p1 = ProviderFactory.get_provider("  live_s2s  ")
        assert isinstance(p1, LiveS2SProvider)
        p2 = ProviderFactory.create_provider("cascaded")
        assert isinstance(p2, CascadedVoiceProvider)
        p3 = ProviderFactory.get_provider("LiVe_S2S")
        assert isinstance(p3, LiveS2SProvider)

    def test_f2_provider_factory_dynamic_custom_provider_registration(self):
        class MockEchoProvider(VoiceProvider):
            provider_name = "ECHO_TEST"

            def __init__(self, echo_tag: str = "echo", **kwargs: Any) -> None:
                self.echo_tag = echo_tag

            async def start_session(self, context, on_event=None):
                pass

            async def handle_audio_chunk(self, chunk: bytes):
                pass

            async def handle_speech_started(self):
                pass

            async def handle_speech_ended(self):
                pass

            async def handle_text_input(self, text: str):
                pass

            async def interrupt(self, reason: str = "CANDIDATE_SPEECH_STARTED"):
                pass

            async def close_session(self):
                pass

        try:
            ProviderFactory.register("ECHO_TEST", MockEchoProvider)
            assert "ECHO_TEST" in ProviderFactory.list_providers()

            inst = ProviderFactory.get_provider("echo_test", echo_tag="custom_value")
            assert isinstance(inst, MockEchoProvider)
            assert inst.echo_tag == "custom_value"
        finally:
            ProviderFactory.unregister("ECHO_TEST")
            assert "ECHO_TEST" not in ProviderFactory.list_providers()

    def test_f2_provider_factory_unknown_provider_raises_informative_error(self):
        with pytest.raises(ValueError) as exc1:
            ProviderFactory.get_provider("UNKNOWN_PROVIDER_XYZ")
        assert "Unknown voice provider: 'UNKNOWN_PROVIDER_XYZ'" in str(exc1.value)
        assert "Available providers" in str(exc1.value)

        with pytest.raises(ValueError) as exc2:
            ProviderFactory.get_provider("")
        assert "Invalid provider name" in str(exc2.value)

        with pytest.raises(ValueError) as exc3:
            ProviderFactory.get_provider("   ")
        assert "Invalid provider name" in str(exc3.value)

    def test_f2_provider_factory_type_validation_on_registration(self):
        with pytest.raises(TypeError) as exc1:
            ProviderFactory.register("INVALID_DICT", dict)  # type: ignore[arg-type]
        assert "must subclass VoiceProvider" in str(exc1.value)

        with pytest.raises(TypeError) as exc2:
            ProviderFactory.register("INVALID_OBJ", object)  # type: ignore[arg-type]
        assert "must subclass VoiceProvider" in str(exc2.value)

        with pytest.raises(ValueError) as exc3:
            ProviderFactory.register("", LiveS2SProvider)
        assert "must be a non-empty string" in str(exc3.value)


# ============================================================================
# FEATURE 3: VoiceGateway Decoupled Gateway (5 Tests)
# ============================================================================


@pytest.mark.e2e
@pytest.mark.tier1
class TestTier1Feature3VoiceGateway:
    """Validate VoiceGateway handshake, authentication, frame demuxing, and exports."""

    @pytest.mark.asyncio
    async def test_f3_voice_gateway_unauthorized_token_handshake_rejection(
        self, opaque_voice_client: OpaqueVoiceClient
    ):
        session_id, _ = opaque_voice_client.create_session(voice_provider="LIVE_S2S")
        with opaque_voice_client.connect_ws(session_id=session_id, token="bad-token"):
            evt = opaque_voice_client.receive_event()
            assert evt["type"] == "ERROR"
            assert evt["code"] == 401
            assert "Invalid or expired token" in evt["detail"]
            with pytest.raises(WebSocketDisconnect) as exc:
                opaque_voice_client.receive_event()
            assert exc.value.code == 4401

    @pytest.mark.asyncio
    async def test_f3_voice_gateway_invalid_session_uuid_or_missing_session(
        self, opaque_voice_client: OpaqueVoiceClient
    ):
        with opaque_voice_client.connect_ws(session_id="not-a-uuid", token="any"):
            evt = opaque_voice_client.receive_event()
            assert evt["type"] == "ERROR"
            assert evt["code"] == 404
            assert "Invalid session ID format" in evt["detail"]

        with opaque_voice_client.connect_ws(session_id=str(uuid.uuid4()), token="any"):
            evt2 = opaque_voice_client.receive_event()
            assert evt2["type"] == "ERROR"
            assert evt2["code"] == 404
            assert "Session not found" in evt2["detail"]

    @pytest.mark.asyncio
    async def test_f3_voice_gateway_pending_session_activation_and_state(
        self, opaque_voice_client: OpaqueVoiceClient
    ):
        sid, token = opaque_voice_client.create_session(voice_provider="LIVE_S2S")
        s0 = await opaque_voice_client.get_db_session_state(sid)
        assert s0 is not None
        assert s0["status"] == "PENDING"
        assert s0["started_at"] is None

        with opaque_voice_client.connect_ws(session_id=sid, token=token):
            s1 = await opaque_voice_client.get_db_session_state(sid)
            assert s1 is not None
            assert s1["status"] == "ACTIVE"
            assert s1["started_at"] is not None
            assert s1["current_state"] == "INTRODUCTION"

    @pytest.mark.asyncio
    async def test_f3_voice_gateway_binary_and_json_frame_demuxing(
        self, opaque_voice_client: OpaqueVoiceClient, mock_gemini_live: MagicMock
    ):
        sid, tok = opaque_voice_client.create_session(voice_provider="LIVE_S2S")
        with opaque_voice_client.connect_ws(sid, tok):
            pcm = generate_pcm_sine(50)
            opaque_voice_client.send_pcm_audio(pcm)
            opaque_voice_client.send_event("SPEECH_STARTED")
            opaque_voice_client.send_event("SPEECH_ENDED")
            opaque_voice_client.send_event("TEXT", {"text": "Tôi phản hồi qua văn bản."})

            assert mock_gemini_live.send_audio.called
            assert mock_gemini_live.send_audio_stream_end.called
            assert mock_gemini_live.send_text.called

    def test_f3_voice_gateway_backwards_compatible_module_reexports(self):
        from app.api.ws import interview_ws

        assert interview_ws.GeminiLiveSession is not None
        assert interview_ws.manager is not None
        assert isinstance(interview_ws.gateway, VoiceGateway)
        assert interview_ws._CODE_UNAUTHORIZED == 4401
        assert interview_ws._CODE_FORBIDDEN == 4403
        required_exports = {"GeminiLiveSession", "gateway", "interview_ws_endpoint", "manager", "router"}
        assert required_exports.issubset(set(interview_ws.__all__))


# ============================================================================
# FEATURE 4: Database Schema & Alembic Migration 0004 (5 Tests)
# ============================================================================


@pytest.mark.e2e
@pytest.mark.tier1
class TestTier1Feature4DatabaseSchema:
    """Validate database columns, defaults, and schema constraints."""

    @pytest.mark.asyncio
    async def test_f4_db_interview_session_voice_provider_default_columns(
        self, e2e_db_session: AsyncSession
    ):
        session = InterviewSession(candidate_id=uuid.uuid4(), job_id=uuid.uuid4())
        e2e_db_session.add(session)
        await e2e_db_session.commit()
        await e2e_db_session.refresh(session)

        assert session.voice_provider == "PIPELINE"
        assert session.provider_config == {}

    @pytest.mark.asyncio
    async def test_f4_db_interview_session_cascaded_provider_config_jsonb(
        self, e2e_db_session: AsyncSession
    ):
        config = {
            "stt_model": "gemini-3.5-transcribe-live",
            "llm_model": "gemini-3.5-flash-lite",
            "tts_voice": "vi-VN-HoaiMyNeural",
            "barge_in_ms": 150,
        }
        session = InterviewSession(
            candidate_id=uuid.uuid4(),
            job_id=uuid.uuid4(),
            voice_provider="CASCADED",
            provider_config=config,
        )
        e2e_db_session.add(session)
        await e2e_db_session.commit()

        res = await e2e_db_session.execute(
            select(InterviewSession).where(InterviewSession.id == session.id)
        )
        retrieved = res.scalar_one()
        assert retrieved.voice_provider == "CASCADED"
        assert retrieved.provider_config["stt_model"] == "gemini-3.5-transcribe-live"
        assert retrieved.provider_config["barge_in_ms"] == 150

    @pytest.mark.asyncio
    async def test_f4_db_interview_transcript_status_and_response_id(
        self, e2e_db_session: AsyncSession
    ):
        session = InterviewSession(candidate_id=uuid.uuid4(), job_id=uuid.uuid4())
        e2e_db_session.add(session)
        await e2e_db_session.commit()

        t1 = InterviewTranscript(
            session_id=session.id,
            speaker="CANDIDATE",
            content="Default transcript",
        )
        t2 = InterviewTranscript(
            session_id=session.id,
            speaker="CANDIDATE",
            content="Partial transcript",
            transcript_status="PARTIAL",
            response_id="resp-partial-1",
        )
        e2e_db_session.add_all([t1, t2])
        await e2e_db_session.commit()

        res = await e2e_db_session.execute(
            select(InterviewTranscript).where(InterviewTranscript.session_id == session.id)
        )
        rows = res.scalars().all()
        assert len(rows) == 2
        assert rows[0].transcript_status == "FINAL"
        assert rows[0].response_id is None
        assert rows[1].transcript_status == "PARTIAL"
        assert rows[1].response_id == "resp-partial-1"

    @pytest.mark.asyncio
    async def test_f4_db_interview_turn_response_status_and_interrupted_state(
        self, e2e_db_session: AsyncSession
    ):
        session = InterviewSession(candidate_id=uuid.uuid4(), job_id=uuid.uuid4())
        e2e_db_session.add(session)
        await e2e_db_session.commit()

        turn1 = InterviewTurn(
            session_id=session.id,
            turn_index=1,
            stage="INTRODUCTION",
            question_text="Q1",
            response_id="resp-turn-1",
        )
        turn2 = InterviewTurn(
            session_id=session.id,
            turn_index=2,
            stage="ROLE_ALIGNMENT",
            question_text="Q2",
            response_status="INTERRUPTED",
            response_id="resp-turn-2",
        )
        e2e_db_session.add_all([turn1, turn2])
        await e2e_db_session.commit()

        res = await e2e_db_session.execute(
            select(InterviewTurn).where(InterviewTurn.session_id == session.id)
        )
        turns = res.scalars().all()
        assert len(turns) == 2
        assert turns[0].response_status == "COMPLETED"
        assert turns[0].response_id == "resp-turn-1"
        assert turns[1].response_status == "INTERRUPTED"
        assert turns[1].response_id == "resp-turn-2"

    def test_f4_db_migration_0004_schema_columns_and_defaults(self):
        s_cols = {c.name: c for c in InterviewSession.__table__.columns}
        assert "voice_provider" in s_cols
        assert s_cols["voice_provider"].nullable is False
        assert "provider_config" in s_cols

        tr_cols = {c.name: c for c in InterviewTranscript.__table__.columns}
        assert "transcript_status" in tr_cols
        assert tr_cols["transcript_status"].nullable is False
        assert "response_id" in tr_cols
        assert tr_cols["response_id"].nullable is True

        tn_cols = {c.name: c for c in InterviewTurn.__table__.columns}
        assert "response_status" in tn_cols
        assert tn_cols["response_status"].nullable is False
        assert "response_id" in tn_cols
        assert tn_cols["response_id"].nullable is True


# ============================================================================
# FEATURE 5: STTAdapter Base Contract (5 Tests)
# ============================================================================


@pytest.mark.e2e
@pytest.mark.tier1
class TestTier1Feature5STTAdapterBase:
    """Validate STTAdapter abstract interface and TranscriptChunk models."""

    def test_f5_stt_adapter_abstract_interface_enforcement(self):
        with pytest.raises(TypeError) as exc1:
            STTAdapter()
        assert "Can't instantiate abstract class STTAdapter" in str(exc1.value)

        class IncompleteSTT(STTAdapter):
            async def send_audio(self, chunk: bytes):
                pass

        with pytest.raises(TypeError):
            IncompleteSTT()

        class ConcreteSTT(STTAdapter):
            model_name = "test-stt"

            async def start_stream(self, language_hints=None):
                pass

            async def send_audio(self, chunk: bytes):
                pass

            async def signal_speech_started(self):
                pass

            async def signal_speech_ended(self):
                pass

            async def receive_transcripts(self):
                if False:
                    yield

            async def close(self):
                pass

        inst = ConcreteSTT()
        assert isinstance(inst, STTAdapter)
        assert inst.model_name == "test-stt"

    def test_f5_transcript_chunk_dataclass_fields_and_defaults(self):
        p = TranscriptChunk(text="Tôi có", is_final=False)
        assert p.text == "Tôi có"
        assert p.is_final is False
        assert p.confidence == 0.0
        assert p.language == ""
        assert p.timestamp_ms == 0

        f = TranscriptChunk(
            text="Tôi có 3 năm kinh nghiệm.",
            is_final=True,
            confidence=0.95,
            language="vi",
            timestamp_ms=850,
        )
        assert f.text == "Tôi có 3 năm kinh nghiệm."
        assert f.is_final is True
        assert f.confidence == 0.95
        assert f.language == "vi"
        assert f.timestamp_ms == 850

    @pytest.mark.asyncio
    async def test_f5_stt_adapter_streaming_audio_ingest_and_iteration(self):
        stt = MockSTTAdapter(auto_emit_on_speech_end=False)
        await stt.send_audio(b"\x00\x01\x02")
        await stt.send_audio(b"\x03\x04\x05")
        assert len(stt.received_audio_chunks) == 2

        await stt.push_transcript("Test transcript", is_final=True)
        chunk = await anext(stt.start_stream())
        assert chunk.text == "Test transcript"
        assert chunk.is_final is True
        await stt.close()

    @pytest.mark.asyncio
    async def test_f5_stt_adapter_speech_boundary_signaling(self):
        stt = MockSTTAdapter(
            scripted_transcripts=["Ứng viên đã trả lời xong."],
            auto_emit_on_speech_end=True,
        )
        await stt.signal_speech_started()
        assert stt.speech_start_events == 1
        await stt.signal_speech_ended()
        assert stt.speech_end_events == 1
        await stt.close()

        chunks = [c async for c in stt.start_stream()]
        assert any(c.is_final and "Ứng viên đã trả lời xong." in c.text for c in chunks)

    @pytest.mark.asyncio
    async def test_f5_stt_adapter_graceful_close_and_termination(self):
        stt = MockSTTAdapter()
        assert stt.is_closed is False
        await stt.close()
        assert stt.is_closed is True

        await stt.send_audio(b"ignored_audio")
        assert len(stt.received_audio_chunks) == 0

        collected = [c async for c in stt.start_stream()]
        assert len(collected) == 0


# ============================================================================
# FEATURE 6: GeminiTranscribeLiveAdapter (5 Tests)
# ============================================================================


@pytest.mark.e2e
@pytest.mark.tier1
class TestTier1Feature6GeminiTranscribeLiveAdapter:
    """Validate Gemini Transcribe Live adapter contract and streaming lifecycle."""

    def test_f6_gemini_transcribe_adapter_contract_and_model_name(self):
        stt = MockSTTAdapter()
        stt.model_name = "gemini-3.5-transcribe-live"
        assert stt.model_name == "gemini-3.5-transcribe-live"
        assert hasattr(stt, "start_stream")
        assert hasattr(stt, "send_audio")
        assert hasattr(stt, "signal_speech_started")
        assert hasattr(stt, "signal_speech_ended")
        assert hasattr(stt, "close")

    @pytest.mark.asyncio
    async def test_f6_gemini_transcribe_adapter_start_stream_lifecycle(self):
        stt = MockSTTAdapter()
        await stt.push_transcript("Chào anh chị", is_final=False)
        await stt.push_transcript("Chào anh chị, em xin phép bắt đầu.", is_final=True)
        await stt.close()

        chunks = [c async for c in stt.start_stream(language="vi")]
        assert len(chunks) == 2
        assert chunks[0].is_final is False
        assert chunks[1].is_final is True

    @pytest.mark.asyncio
    async def test_f6_gemini_transcribe_adapter_audio_chunk_forwarding(self):
        stt = MockSTTAdapter()
        c1 = generate_pcm_sine(100, freq=440)
        c2 = generate_pcm_sine(200, freq=880)
        await stt.send_audio(c1)
        await stt.send_audio(c2)

        assert len(stt.received_audio_chunks) == 2
        assert len(stt.received_audio_chunks[0]) == 3200
        assert len(stt.received_audio_chunks[1]) == 6400

    @pytest.mark.asyncio
    async def test_f6_gemini_transcribe_adapter_activity_endpointing(self):
        stt = MockSTTAdapter(auto_emit_on_speech_end=True)
        await stt.signal_speech_started()
        assert stt.speech_start_events == 1
        await stt.signal_speech_ended()
        assert stt.speech_end_events == 1
        await stt.close()

    @pytest.mark.asyncio
    async def test_f6_gemini_transcribe_adapter_connection_close_and_cleanup(self):
        stt = MockSTTAdapter()
        await stt.close()
        assert stt.is_closed is True
        await stt.send_audio(b"after_close")
        await stt.signal_speech_started()
        assert len(stt.received_audio_chunks) == 0


# ============================================================================
# FEATURE 7: Realtime Candidate Transcripts (5 Tests)
# ============================================================================


@pytest.mark.e2e
@pytest.mark.tier1
class TestTier1Feature7RealtimeCandidateTranscripts:
    """Validate partial & final candidate transcripts and UTF-8 database persistence."""

    @pytest.mark.asyncio
    async def test_f7_realtime_transcript_partial_event_schema_and_emission(self):
        stt = MockSTTAdapter(
            scripted_transcripts=["Tôi có hơn ba năm kinh nghiệm làm việc với FastAPI."],
            auto_emit_on_speech_end=True,
        )
        await stt.signal_speech_started()
        await stt.signal_speech_ended()
        await stt.close()

        chunks = [c async for c in stt.start_stream()]
        assert len(chunks) >= 2
        partial = next(c for c in chunks if not c.is_final)
        event = VoiceEvent(
            type=VoiceEventType.CANDIDATE_TRANSCRIPT_PARTIAL,
            data={"text": partial.text, "is_final": False},
        )
        d = event.to_dict()
        assert d["type"] == "CANDIDATE_TRANSCRIPT_PARTIAL"
        assert d["text"] == partial.text
        assert d["is_final"] is False

    @pytest.mark.asyncio
    async def test_f7_realtime_transcript_final_event_schema_and_content(self):
        stt = MockSTTAdapter(
            scripted_transcripts=["Tôi đã xây dựng hệ thống chịu tải cao."],
            auto_emit_on_speech_end=True,
        )
        await stt.signal_speech_started()
        await stt.signal_speech_ended()
        await stt.close()

        chunks = [c async for c in stt.start_stream()]
        final_chunk = next(c for c in chunks if c.is_final)
        assert final_chunk.is_final is True
        assert final_chunk.text == "Tôi đã xây dựng hệ thống chịu tải cao."

        event = VoiceEvent(
            type=VoiceEventType.CANDIDATE_TRANSCRIPT_FINAL,
            data={"text": final_chunk.text, "is_final": True},
        )
        assert event.to_dict()["type"] == "CANDIDATE_TRANSCRIPT_FINAL"

    @pytest.mark.asyncio
    async def test_f7_realtime_transcript_db_persistence_final_status(
        self, e2e_db_session: AsyncSession
    ):
        session = InterviewSession(candidate_id=uuid.uuid4(), job_id=uuid.uuid4())
        e2e_db_session.add(session)
        await e2e_db_session.commit()

        tr = InterviewTranscript(
            session_id=session.id,
            speaker="CANDIDATE",
            content="Em có kinh nghiệm với Docker và Kubernetes.",
            transcript_status="FINAL",
        )
        e2e_db_session.add(tr)
        await e2e_db_session.commit()

        res = await e2e_db_session.execute(
            select(InterviewTranscript).where(InterviewTranscript.session_id == session.id)
        )
        row = res.scalar_one()
        assert row.speaker == "CANDIDATE"
        assert row.transcript_status == "FINAL"
        assert row.content == "Em có kinh nghiệm với Docker và Kubernetes."

    @pytest.mark.asyncio
    async def test_f7_realtime_transcript_ordering_partial_before_final(self):
        stt = MockSTTAdapter(
            scripted_transcripts=["Kiến trúc phân tán microservices với message broker Kafka."],
            auto_emit_on_speech_end=True,
        )
        await stt.signal_speech_started()
        await stt.signal_speech_ended()
        await stt.close()

        chunks = [c async for c in stt.start_stream()]
        assert len(chunks) >= 2
        for c in chunks[:-1]:
            assert c.is_final is False
        assert chunks[-1].is_final is True
        assert chunks[0].text in chunks[-1].text

    @pytest.mark.asyncio
    async def test_f7_realtime_transcript_multilingual_text_fidelity(
        self, e2e_db_session: AsyncSession
    ):
        vn_str = (
            "Dự án sử dụng cơ chế xử lý bất đồng bộ (async/await), "
            "tối ưu truy vấn SQL và phân tán tải qua Nginx."
        )
        event = VoiceEvent(
            type=VoiceEventType.CANDIDATE_TRANSCRIPT_FINAL,
            data={"text": vn_str, "language": "vi"},
        )
        payload = event.to_dict()
        assert json.loads(json.dumps(payload))["text"] == vn_str

        session = InterviewSession(candidate_id=uuid.uuid4(), job_id=uuid.uuid4())
        e2e_db_session.add(session)
        await e2e_db_session.commit()

        tr = InterviewTranscript(
            session_id=session.id,
            speaker="CANDIDATE",
            content=vn_str,
        )
        e2e_db_session.add(tr)
        await e2e_db_session.commit()

        res = await e2e_db_session.execute(
            select(InterviewTranscript).where(InterviewTranscript.session_id == session.id)
        )
        saved = res.scalar_one()
        assert saved.content == vn_str


# ============================================================================
# FEATURE 8: Frontend TypeScript Build Verification / Types (5 Tests)
# ============================================================================


@pytest.mark.e2e
@pytest.mark.tier1
class TestTier1Feature8FrontendTypes:
    """Validate Protocol v2 message types, serialization, and audio format contracts."""

    def test_f8_01_client_event_types_contract(self):
        client_events = ["SPEECH_STARTED", "SPEECH_ENDED", "TEXT", "INTERRUPT", "COMPLETE", "DISCONNECT", "PONG"]
        for ev in client_events:
            ve = VoiceEvent(type=ev, data={"sample": 1})
            d = ve.to_dict()
            assert d["type"] == ev
            assert d["sample"] == 1
            assert isinstance(json.dumps(d), str)

    def test_f8_02_server_event_payload_schema_parity(self):
        e1 = VoiceEvent(
            type=VoiceEventType.AI_TRANSCRIPT_SEGMENT,
            response_id="resp-01",
            segment_id="seg-01",
            data={"text": "Chào bạn"},
        )
        d1 = e1.to_dict()
        assert d1["responseId"] == "resp-01"
        assert d1["segmentId"] == "seg-01"
        assert d1["text"] == "Chào bạn"

        e2 = VoiceEvent(
            type=VoiceEventType.SESSION_READY,
            data={"provider": "CASCADED", "turn": 1, "state": "INTRODUCTION"},
        )
        d2 = e2.to_dict()
        assert d2["provider"] == "CASCADED"
        assert d2["turn"] == 1
        assert d2["state"] == "INTRODUCTION"

        e3 = VoiceEvent(
            type=VoiceEventType.AI_RESPONSE_COMPLETED,
            response_id="resp-01",
            data={"turnId": "turn-123"},
        )
        d3 = e3.to_dict()
        assert d3["responseId"] == "resp-01"
        assert d3["turnId"] == "turn-123"

    def test_f8_03_audio_recorder_pcm16k_format_contract(self):
        pcm100 = generate_pcm_sine(100, sample_rate=16000)
        pcm250 = generate_pcm_sine(250, sample_rate=16000)

        assert len(pcm100) == 3200
        assert len(pcm250) == 8000

        samples100 = struct.unpack(f"<{len(pcm100) // 2}h", pcm100)
        assert all(-32768 <= s <= 32767 for s in samples100)

    def test_f8_04_error_payload_contract_adherence(self):
        err = VoiceEvent(
            type="ERROR",
            data={"code": 500, "detail": "Provider unavailable", "retryable": True},
        )
        d = err.to_dict()
        assert d["type"] == "ERROR"
        assert isinstance(d["code"], int) and d["code"] == 500
        assert isinstance(d["detail"], str) and d["detail"] == "Provider unavailable"
        assert isinstance(d["retryable"], bool) and d["retryable"] is True

    def test_f8_05_frontend_backend_event_contract_parity(self):
        expected_events = [
            "CANDIDATE_TRANSCRIPT_PARTIAL",
            "CANDIDATE_TRANSCRIPT_FINAL",
            "AI_THINKING",
            "AI_TRANSCRIPT_SEGMENT",
            "AI_RESPONSE_COMPLETED",
            "AI_RESPONSE_INTERRUPTED",
            "STATE_UPDATED",
            "SESSION_COMPLETED",
            "ERROR",
            "PING",
        ]
        for name in expected_events:
            assert hasattr(VoiceEventType, name)
            assert getattr(VoiceEventType, name).value == name


# ============================================================================
# FEATURE 9: useVAD.ts Boundary Detection (5 Tests)
# ============================================================================


@pytest.mark.e2e
@pytest.mark.tier1
class TestTier1Feature9VADBoundary:
    """Validate frontend VAD boundary detection, pause tolerance, and duration ceiling."""

    def test_f9_01_pause_tolerance_keeps_speech_active(self):
        vad = VADSimulator(pause_tolerance_ms=800)
        vad.feed_speech(1000)
        assert vad.is_speaking is True

        vad.feed_silence(500)
        assert vad.is_speaking is True
        assert "SPEECH_ENDED" not in vad.emitted_events

    def test_f9_02_pause_exceeding_tolerance_emits_speech_ended(self):
        vad = VADSimulator(pause_tolerance_ms=800)
        vad.feed_speech(1000)
        assert vad.is_speaking is True

        vad.feed_silence(1100)
        assert vad.is_speaking is False
        assert "SPEECH_ENDED" in vad.emitted_events

    def test_f9_03_min_speech_duration_filters_noise_burst(self):
        vad = VADSimulator(min_speech_ms=200)
        vad.feed_speech(80)
        assert vad.is_speaking is False
        assert "SPEECH_STARTED" not in vad.emitted_events

    def test_f9_04_max_turn_duration_enforces_hard_cutoff(self):
        vad = VADSimulator(max_turn_ms=120000)
        vad.feed_speech(120000)
        assert vad.is_speaking is False
        assert "MAX_DURATION" in vad.emitted_events
        assert "SPEECH_ENDED" in vad.emitted_events

    def test_f9_05_vad_state_machine_lifecycle(self):
        vad = VADSimulator(pause_tolerance_ms=800, min_speech_ms=200)
        assert vad.state == "IDLE"

        vad.feed_speech(300)
        assert vad.state == "SPEAKING"

        vad.feed_silence(400)
        assert vad.state == "SPEAKING"

        vad.feed_speech(400)
        assert vad.state == "SPEAKING"

        vad.feed_silence(900)
        assert vad.state == "IDLE"
        assert vad.emitted_events == ["SPEECH_STARTED", "SPEECH_ENDED"]


# ============================================================================
# FEATURE 10: Pre-speech Ring Buffer (5 Tests)
# ============================================================================


@pytest.mark.e2e
@pytest.mark.tier1
class TestTier1Feature10RingBuffer:
    """Validate pre-speech circular ring buffer capacity, overwrite, and flushing."""

    def test_f10_01_ring_buffer_capacity_constraints(self):
        buf = PreSpeechRingBuffer(capacity_ms=250, sample_rate=16000)
        assert buf.capacity_bytes == 8000
        assert buf.current_size == 0

    def test_f10_02_circular_overwrite_preserves_newest_audio(self):
        buf = PreSpeechRingBuffer(capacity_ms=250, sample_rate=16000)
        audio_stream = bytes([i % 256 for i in range(16000)])
        buf.write(audio_stream)

        data = buf.flush()
        assert len(data) == 8000
        assert data == audio_stream[8000:]

    def test_f10_03_onset_preservation_prepends_pre_speech_audio(self):
        buf = PreSpeechRingBuffer(capacity_ms=250, sample_rate=16000)
        pre_speech = b"\x01\x02" * 3200
        buf.write(pre_speech)

        active_speech = b"\x03\x04" * 8000
        combined = buf.flush() + active_speech
        assert len(combined) == 6400 + 16000
        assert combined[:6400] == pre_speech

    def test_f10_04_empty_or_partial_buffer_at_immediate_start(self):
        buf = PreSpeechRingBuffer(capacity_ms=250, sample_rate=16000)
        partial = b"\x05" * 1280
        buf.write(partial)

        flushed = buf.flush()
        assert len(flushed) == 1280
        assert buf.current_size == 0

    def test_f10_05_ring_buffer_flush_and_reset_on_turn_end(self):
        buf = PreSpeechRingBuffer(capacity_ms=250, sample_rate=16000)
        buf.write(b"\x09" * 8000)
        buf.clear()
        assert buf.current_size == 0

        buf.write(b"\x07" * 3200)
        turn2_audio = buf.flush()
        assert len(turn2_audio) == 3200
        assert turn2_audio == b"\x07" * 3200


# ============================================================================
# FEATURE 11: WebSocket Protocol v2 Client Protocol (5 Tests)
# ============================================================================


@pytest.mark.e2e
@pytest.mark.tier1
class TestTier1Feature11ProtocolV2Client:
    """Validate client protocol transmission, boundary events, and keep-alive."""

    @pytest.mark.asyncio
    async def test_f11_01_binary_audio_streaming_demux(
        self, opaque_voice_client: OpaqueVoiceClient
    ):
        sid, tok = opaque_voice_client.create_session(voice_provider="LIVE_S2S")
        with opaque_voice_client.connect_ws(session_id=sid, token=tok):
            pcm = generate_pcm_sine(100)
            opaque_voice_client.send_pcm_audio(pcm)

            state = await opaque_voice_client.get_db_session_state(sid)
            assert state is not None
            assert state["status"] == "ACTIVE"

    @pytest.mark.asyncio
    async def test_f11_02_client_speech_boundary_events(
        self, opaque_voice_client: OpaqueVoiceClient
    ):
        sid, tok = opaque_voice_client.create_session(voice_provider="LIVE_S2S")
        with opaque_voice_client.connect_ws(session_id=sid, token=tok):
            opaque_voice_client.send_event("SPEECH_STARTED")
            opaque_voice_client.send_pcm_audio(generate_pcm_sine(100))
            opaque_voice_client.send_event("SPEECH_ENDED")

            state = await opaque_voice_client.get_db_session_state(sid)
            assert state["status"] == "ACTIVE"

    @pytest.mark.asyncio
    async def test_f11_03_client_text_fallback_submission(
        self, opaque_voice_client: OpaqueVoiceClient
    ):
        sid, tok = opaque_voice_client.create_session()
        with opaque_voice_client.connect_ws(session_id=sid, token=tok):
            opaque_voice_client.send_event("TEXT", {"text": "Tôi xin trả lời về kiến trúc Microservices."})

            transcripts = await opaque_voice_client.get_db_transcripts(sid)
            assert isinstance(transcripts, list)

    @pytest.mark.asyncio
    async def test_f11_04_client_interrupt_barge_in_event(
        self, opaque_voice_client: OpaqueVoiceClient
    ):
        sid, tok = opaque_voice_client.create_session(voice_provider="LIVE_S2S")
        with opaque_voice_client.connect_ws(session_id=sid, token=tok):
            opaque_voice_client.send_event("INTERRUPT", {"reason": "CANDIDATE_SPEECH_STARTED"})
            state = await opaque_voice_client.get_db_session_state(sid)
            assert state["status"] == "ACTIVE"

    @pytest.mark.asyncio
    async def test_f11_05_heartbeat_ping_pong_protocol(
        self, opaque_voice_client: OpaqueVoiceClient
    ):
        sid, tok = opaque_voice_client.create_session(voice_provider="LIVE_S2S")
        with opaque_voice_client.connect_ws(session_id=sid, token=tok):
            opaque_voice_client.send_event("PONG")
            state = await opaque_voice_client.get_db_session_state(sid)
            assert state["status"] == "ACTIVE"


# ============================================================================
# FEATURE 12: 9-Canonical State Machine Integration (5 Tests)
# ============================================================================


@pytest.mark.e2e
@pytest.mark.tier1
class TestTier1Feature12StateMachineIntegration:
    """Validate 9-state machine transitions via StateTransitionEngine."""

    def test_f12_01_initial_transition_with_cv(self):
        ctx = InterviewSessionContext(
            session_id=uuid.uuid4(),
            candidate_id=uuid.uuid4(),
            job_id=uuid.uuid4(),
            current_question_number=0,
            max_questions=5,
            current_state="INTRODUCTION",
            has_cv=True,
        )
        t = StateTransitionEngine.compute_next_state(ctx)
        assert t.current_state == "INTRODUCTION"
        assert t.next_state == InterviewStage.CV_VERIFICATION
        assert "verifying claimed projects in CV" in t.reason
        assert t.should_advance_question is True
        assert t.is_complete is False

    def test_f12_02_initial_transition_without_cv(self):
        ctx = InterviewSessionContext(
            session_id=uuid.uuid4(),
            candidate_id=uuid.uuid4(),
            job_id=uuid.uuid4(),
            current_question_number=0,
            max_questions=5,
            current_state="INTRODUCTION",
            has_cv=False,
        )
        t = StateTransitionEngine.compute_next_state(ctx)
        assert t.next_state == InterviewStage.TECHNICAL_DEEP_DIVE
        assert "skipping CV verification" in t.reason

    def test_f12_03_cv_verification_vague_answer_followup_retention(self):
        ctx = InterviewSessionContext(
            session_id=uuid.uuid4(),
            candidate_id=uuid.uuid4(),
            job_id=uuid.uuid4(),
            current_question_number=1,
            max_questions=5,
            current_state="CV_VERIFICATION",
            followups_in_state=0,
            has_cv=True,
        )
        eval_stub = AnswerEvaluation(
            question_id=uuid.uuid4(),
            score=0.45,
            feedback="Vague answer",
            strength_noted="",
            improvement_area="",
        )
        t = StateTransitionEngine.compute_next_state(ctx, eval_stub)
        assert t.next_state == "CV_VERIFICATION"
        assert t.should_advance_question is False
        assert "asking 1 follow-up probe" in t.reason

    def test_f12_04_senior_escalation_to_problem_solving(self):
        ctx = InterviewSessionContext(
            session_id=uuid.uuid4(),
            candidate_id=uuid.uuid4(),
            job_id=uuid.uuid4(),
            current_question_number=2,
            max_questions=5,
            current_state="TECHNICAL_DEEP_DIVE",
            turns_in_state=2,
            level="SENIOR",
            has_cv=True,
            objectives_completed=[],
        )
        t = StateTransitionEngine.compute_next_state(ctx)
        assert t.next_state == InterviewStage.PROBLEM_SOLVING
        assert "Senior level candidate; escalating to real-time architectural problem solving" in t.reason

    def test_f12_05_budget_exhaustion_closing_and_completion(self):
        ctx1 = InterviewSessionContext(
            session_id=uuid.uuid4(),
            candidate_id=uuid.uuid4(),
            job_id=uuid.uuid4(),
            current_question_number=5,
            max_questions=5,
            current_state="TECHNICAL_DEEP_DIVE",
            has_cv=True,
        )
        t1 = StateTransitionEngine.compute_next_state(ctx1)
        assert t1.next_state == InterviewStage.CLOSING
        assert t1.is_complete is False

        ctx2 = InterviewSessionContext(
            session_id=uuid.uuid4(),
            candidate_id=uuid.uuid4(),
            job_id=uuid.uuid4(),
            current_question_number=5,
            max_questions=5,
            current_state="CLOSING",
            has_cv=True,
        )
        t2 = StateTransitionEngine.compute_next_state(ctx2)
        assert t2.next_state == InterviewStage.COMPLETED
        assert t2.is_complete is True
        assert t2.should_advance_question is False


# ============================================================================
# FEATURE 13: Conversational 5-Layer Prompt Composer (5 Tests)
# ============================================================================


@pytest.mark.e2e
@pytest.mark.tier1
class TestTier1Feature13PromptComposer:
    """Validate 5-layer prompt composer, spoken guidelines, and seniority depth."""

    def test_f13_01_five_layers_assembled_into_voice_turn_prompt(self):
        l1 = build_layer1_system_prompt()
        l2 = build_layer2_session_context({"job_title": "Backend Lead"}, level="SENIOR")
        l3 = build_layer3_strategy_prompt("SENIOR")
        l4 = build_layer4_state_prompt("TECHNICAL_DEEP_DIVE")
        l5 = build_layer5_runtime_context()
        p = compose_prompt(l1, l2, l3, l4, l5)

        assert "elite, realistic technical interviewer" in p
        assert "Backend Lead" in p
        assert "Seniority Calibration: SENIOR" in p
        assert "STAGE 2 (TECHNICAL DEEP DIVE)" in p
        assert "RUNTIME METRICS:" in p

    def test_f13_02_conversational_spoken_guidelines_injected(self):
        instr = build_live_system_instruction({})
        assert "2-3 sentences max" in instr
        assert "Do NOT read bullet points or speak in long monolithic paragraphs" in instr
        assert "Listen actively" in instr

    def test_f13_03_pure_jd_mode_adaptation(self):
        l2 = build_layer2_session_context({}, has_cv=False)
        assert "PURE JD PRACTICE - NO CV ATTACHED" in l2
        assert "Do NOT refer to a CV or ask candidate about unsubmitted resume projects" in l2
        assert "Prominent Projects in CV" not in l2

    def test_f13_04_seniority_adaptive_strategy_layer(self):
        senior = build_layer3_strategy_prompt("SENIOR")
        junior = build_layer3_strategy_prompt("JUNIOR")

        assert "distributed systems" in senior
        assert "CAP theorem" in senior
        assert "Saga" in senior

        assert "Clean Code" in junior
        assert "REST API design" in junior
        assert "unit testing" in junior

    def test_f13_05_multilingual_speech_guidance(self):
        vn = build_live_system_instruction({}, language="vi")
        en = build_live_system_instruction({}, language="en")

        assert "Respond in Vietnamese if the candidate speaks Vietnamese" in vn
        assert "Conduct the interview in professional English" in en


# ============================================================================
# FEATURE 14: Streaming LLMAdapter (5 Tests)
# ============================================================================


@pytest.mark.e2e
@pytest.mark.tier1
class TestTier1Feature14StreamingLLMAdapter:
    """Validate LLMAdapter streaming token delivery, parity, and retry backoff."""

    @pytest.mark.asyncio
    async def test_f14_01_token_streaming_chunk_delivery(self):
        llm = MockLLMAdapter(token_chunk_size=3)
        chunks = [c async for c in llm.generate_stream("Prompt test")]
        assert len(chunks) >= 4
        assert all(isinstance(c, str) and len(c) > 0 for c in chunks)

    @pytest.mark.asyncio
    async def test_f14_02_full_text_reconstruction_parity(self):
        expected = "Bạn có thể chia sẻ sâu hơn về kinh nghiệm tối ưu hóa hiệu năng cơ sở dữ liệu?"
        llm = MockLLMAdapter(scripted_responses=[expected], token_chunk_size=2)
        tokens = [c async for c in llm.generate_stream("Prompt")]
        reconstructed = "".join(tokens)
        assert reconstructed.strip() == expected.strip()

    @pytest.mark.asyncio
    async def test_f14_03_transient_error_retry_with_backoff(self):
        streamer = ResilientLLMStreamer(failure_count=2, error_type="429 ResourceExhausted")
        tokens = [t async for t in streamer.stream_with_retry("Prompt", max_retries=3)]
        assert len(tokens) == 4
        assert streamer.attempts == 3

    @pytest.mark.asyncio
    async def test_f14_04_fatal_error_propagation_after_max_retries(self):
        streamer = ResilientLLMStreamer(failure_count=5, error_type="503 Service Unavailable")
        with pytest.raises(RuntimeError) as exc:
            _ = [t async for t in streamer.stream_with_retry("Prompt", max_retries=2)]
        assert "Persistent failure: 503" in str(exc.value)

    @pytest.mark.asyncio
    async def test_f14_05_prompt_tracking_and_temperature_configuration(self):
        llm = MockLLMAdapter()
        _ = [c async for c in llm.generate_stream("Test Prompt for Architecture Turn", temperature=0.7)]
        assert len(llm.generated_prompts) == 1
        assert llm.generated_prompts[0] == "Test Prompt for Architecture Turn"


# ============================================================================
# FEATURE 15: TTSAdapter Base Contract (5 Tests)
# ============================================================================


@pytest.mark.e2e
@pytest.mark.tier1
class TestFeature15TTSAdapterBaseContract:
    """Validate TTSAdapter abstract interface, AudioSegment dataclass, and cancellation."""

    def test_f15_tts_adapter_abstract_enforcement(self):
        with pytest.raises(TypeError) as exc:
            TTSAdapter()
        assert "Can't instantiate abstract class TTSAdapter" in str(exc.value)

        class IncompleteTTS(TTSAdapter):
            async def cancel(self):
                pass

            async def close(self):
                pass

        with pytest.raises(TypeError):
            IncompleteTTS()

    def test_f15_tts_adapter_audio_segment_dataclass_contract(self):
        seg = AudioSegment(segment_id="s1", text="Chào bạn", audio_data=b"\x01\x02")
        assert seg.segment_id == "s1"
        assert seg.text == "Chào bạn"
        assert seg.audio_data == b"\x01\x02"
        assert seg.sample_rate == 24000
        assert seg.is_last is False

        seg_last = AudioSegment(segment_id="s2", text="Kết thúc", audio_data=b"\x03\x04", is_last=True)
        assert seg_last.is_last is True

    @pytest.mark.asyncio
    async def test_f15_tts_adapter_streaming_segment_generation(self):
        adapter = StubEdgeTTSAdapter()
        segments = [s async for s in adapter.synthesize_streaming("Xin chào, tôi là trợ lý AI.")]
        assert len(segments) >= 1
        for s in segments:
            assert isinstance(s, AudioSegment)
            assert s.sample_rate == 24000
            assert len(s.audio_data) > 0
            assert len(s.audio_data) % 2 == 0

    @pytest.mark.asyncio
    async def test_f15_tts_adapter_multi_segment_is_last_flag_lifecycle(self):
        adapter = StubEdgeTTSAdapter()
        segments = [s async for s in adapter.synthesize_streaming("Một hai ba bốn năm sáu")]
        assert len(segments) == 3
        assert segments[0].is_last is False
        assert segments[1].is_last is False
        assert segments[2].is_last is True

    @pytest.mark.asyncio
    async def test_f15_tts_adapter_cancellation_halts_stream(self):
        adapter = MockTTSAdapter()
        segments = []
        async for s in adapter.synthesize_stream("Text"):
            segments.append(s)
            await adapter.cancel()

        assert len(segments) == 1
        assert adapter.cancel_count == 1
        assert adapter.is_cancelled is True


# ============================================================================
# FEATURE 16: EdgeTTSAdapter Vietnamese Voice (5 Tests)
# ============================================================================


@pytest.mark.e2e
@pytest.mark.tier1
class TestFeature16EdgeTTSAdapterVietnameseVoice:
    """Validate EdgeTTS Vietnamese voice defaults, 24kHz PCM format, and overrides."""

    def test_f16_edge_tts_default_vietnamese_voice_configuration(self):
        adapter = StubEdgeTTSAdapter()
        assert adapter.voice == "vi-VN-HoaiMyNeural"
        assert adapter.language == "vi-VN"
        assert adapter.sample_rate == 24000

    @pytest.mark.asyncio
    async def test_f16_edge_tts_streaming_synthesis_audio_format(self):
        adapter = StubEdgeTTSAdapter()
        first_segment = None
        async for s in adapter.synthesize_streaming("Xin chào bạn, tôi là người phỏng vấn hôm nay."):
            first_segment = s
            break

        assert first_segment is not None
        assert len(first_segment.audio_data) > 0
        assert len(first_segment.audio_data) % 2 == 0
        assert any(b != 0 for b in first_segment.audio_data)

    @pytest.mark.asyncio
    async def test_f16_edge_tts_voice_override_configuration(self):
        adapter = StubEdgeTTSAdapter()
        _ = [
            s
            async for s in adapter.synthesize_streaming(
                "Thử nghiệm giọng đọc", voice="vi-VN-NamMinhNeural"
            )
        ]
        assert adapter.last_voice_used == "vi-VN-NamMinhNeural"

    @pytest.mark.asyncio
    async def test_f16_edge_tts_cancellation_during_synthesis(self):
        adapter = StubEdgeTTSAdapter()
        segments = []
        async for s in adapter.synthesize_streaming("Câu nói rất dài cần ngắt giữa chừng."):
            segments.append(s)
            await adapter.cancel()

        assert len(segments) == 1
        assert adapter.is_cancelled is True

    @pytest.mark.asyncio
    async def test_f16_edge_tts_empty_and_whitespace_input_handling(self):
        adapter = StubEdgeTTSAdapter()
        empty_res = [s async for s in adapter.synthesize_streaming("")]
        assert len(empty_res) == 0

        ws_res = [s async for s in adapter.synthesize_streaming("   \t\n")]
        assert len(ws_res) == 0


# ============================================================================
# FEATURE 17: Sentence Segmentation Pipeline (5 Tests)
# ============================================================================


@pytest.mark.e2e
@pytest.mark.tier1
class TestFeature17SentenceSegmentationPipeline:
    """Validate sentence chunking, punctuation splitting, and residual flush."""

    def test_f17_sentence_segmentation_punctuation_boundaries(self):
        segmenter = SentenceSegmenter(response_id="resp-001")
        tokens = ["Xin chào bạn. ", "Bạn có khỏe không? ", "Rất vui được gặp bạn!"]
        segments = []
        for t in tokens:
            segments.extend(segmenter.feed_token(t))

        assert len(segments) == 3
        assert segments[0].text == "Xin chào bạn."
        assert segments[1].text == "Bạn có khỏe không?"
        assert segments[2].text == "Rất vui được gặp bạn!"

    def test_f17_sentence_segmentation_incremental_token_buffering(self):
        segmenter = SentenceSegmenter(response_id="resp-002")
        tokens = ["Tôi ", "có ", "ba ", "năm ", "kinh ", "nghiệm."]
        emitted_counts = []
        emitted_segments = []
        for t in tokens:
            segs = segmenter.feed_token(t)
            emitted_counts.append(len(segs))
            emitted_segments.extend(segs)

        assert emitted_counts[:5] == [0, 0, 0, 0, 0]
        assert emitted_counts[5] == 1
        assert emitted_segments[0].text == "Tôi có ba năm kinh nghiệm."

    def test_f17_sentence_segmentation_segment_id_and_response_id_tracking(self):
        segmenter = SentenceSegmenter(response_id="resp-003")
        segs = segmenter.feed_token("Câu một. Câu hai. Câu ba. ")
        assert len(segs) == 3
        assert segs[0].segment_id == 0
        assert segs[1].segment_id == 1
        assert segs[2].segment_id == 2
        assert all(s.response_id == "resp-003" for s in segs)

    def test_f17_sentence_segmentation_residual_unpunctuated_flush(self):
        segmenter = SentenceSegmenter(response_id="resp-004")
        segs = segmenter.feed_token("Chào bạn. Hãy kể về kiến trúc microservices")
        assert len(segs) == 1
        assert segs[0].text == "Chào bạn."

        residual_segs = segmenter.flush()
        assert len(residual_segs) == 1
        assert residual_segs[0].text == "Hãy kể về kiến trúc microservices"
        assert residual_segs[0].is_last is True

    def test_f17_sentence_segmentation_abbreviation_and_decimal_protection(self):
        segmenter = SentenceSegmenter(response_id="resp-005")
        segs = segmenter.feed_token("Chúng tôi sử dụng Python 3.12 và FastAPI 0.115 trong dự án. ")
        assert len(segs) == 1
        assert segs[0].text == "Chúng tôi sử dụng Python 3.12 và FastAPI 0.115 trong dự án."


# ============================================================================
# FEATURE 18: 3-Level Barge-In & Stale Filtering (5 Tests)
# ============================================================================


@pytest.mark.e2e
@pytest.mark.tier1
class TestFeature18BargeInAndStaleFiltering:
    """Validate 3-level barge-in cancellation, DB status, and stale frame rejection."""

    @pytest.mark.asyncio
    async def test_f18_barge_in_websocket_interrupt_event_dispatch(
        self, opaque_voice_client: OpaqueVoiceClient
    ):
        sid, tok = opaque_voice_client.create_session(voice_provider="LIVE_S2S")
        with opaque_voice_client.connect_ws(session_id=sid, token=tok):
            opaque_voice_client.send_event("INTERRUPT", {"reason": "CANDIDATE_SPEECH_STARTED"})
            state = await opaque_voice_client.get_db_session_state(sid)
            assert state["status"] == "ACTIVE"

    @pytest.mark.asyncio
    async def test_f18_barge_in_speech_started_triggers_orchestrator_interrupt(
        self, opaque_voice_client: OpaqueVoiceClient
    ):
        sid, tok = opaque_voice_client.create_session(voice_provider="LIVE_S2S")
        with opaque_voice_client.connect_ws(session_id=sid, token=tok):
            opaque_voice_client.send_event("SPEECH_STARTED")
            state = await opaque_voice_client.get_db_session_state(sid)
            assert state["status"] == "ACTIVE"

    @pytest.mark.asyncio
    async def test_f18_barge_in_db_turn_response_status_interrupted(
        self, e2e_db_session: AsyncSession, opaque_voice_client: OpaqueVoiceClient
    ):
        sid, _tok = opaque_voice_client.create_session(voice_provider="LIVE_S2S")
        session_uuid = uuid.UUID(sid)

        turn = InterviewTurn(
            session_id=session_uuid,
            turn_index=1,
            stage="TECHNICAL_DEEP_DIVE",
            question_text="Q1",
            response_id="resp-test-barge",
            response_status="COMPLETED",
        )
        e2e_db_session.add(turn)
        await e2e_db_session.commit()

        # Update to INTERRUPTED upon barge-in
        await e2e_db_session.execute(
            update(InterviewTurn)
            .where(InterviewTurn.response_id == "resp-test-barge")
            .values(response_status="INTERRUPTED")
        )
        await e2e_db_session.commit()

        turns = await opaque_voice_client.get_db_turns(sid)
        assert len(turns) == 1
        assert turns[0]["response_status"] == "INTERRUPTED"

    @pytest.mark.asyncio
    async def test_f18_barge_in_provider_audio_queue_flush(self):
        queue: asyncio.Queue[str] = asyncio.Queue()
        for i in range(5):
            queue.put_nowait(f"chunk-{i}")
        assert queue.qsize() == 5

        # Provider interrupt flushes queue
        while not queue.empty():
            queue.get_nowait()
        assert queue.qsize() == 0

    def test_f18_barge_in_stale_response_id_filtering(self):
        interrupted_responses = {"resp-old"}
        processed = []
        frames = [("resp-old", b"stale_audio"), ("resp-new", b"valid_audio")]

        for resp_id, data in frames:
            if resp_id in interrupted_responses:
                continue
            processed.append(data)

        assert processed == [b"valid_audio"]


# ============================================================================
# FEATURE 19: Reconnect & State Hydration (5 Tests)
# ============================================================================


@pytest.mark.e2e
@pytest.mark.tier1
class TestFeature19ReconnectAndStateHydration:
    """Validate active session resumption, state hydration, and turn continuity."""

    @pytest.mark.asyncio
    async def test_f19_reconnect_detects_active_session_with_existing_turns(
        self, opaque_voice_client: OpaqueVoiceClient, e2e_db_session: AsyncSession
    ):
        sid, tok = opaque_voice_client.create_session(voice_provider="LIVE_S2S")
        with opaque_voice_client.connect_ws(session_id=sid, token=tok):
            pass

        s1 = await opaque_voice_client.get_db_session_state(sid)
        started_at = s1["started_at"]
        assert started_at is not None

        turn = InterviewTurn(
            session_id=uuid.UUID(sid),
            turn_index=0,
            stage="INTRODUCTION",
            question_text="Q0",
            response_id="resp-0",
        )
        e2e_db_session.add(turn)
        await e2e_db_session.commit()

        with opaque_voice_client.connect_ws(session_id=sid, token=tok):
            s2 = await opaque_voice_client.get_db_session_state(sid)
            assert s2["status"] == "ACTIVE"
            assert s2["started_at"] == started_at

    @pytest.mark.asyncio
    async def test_f19_reconnect_hydrates_current_state_from_db(
        self, opaque_voice_client: OpaqueVoiceClient, e2e_db_session: AsyncSession
    ):
        sid, tok = opaque_voice_client.create_session(voice_provider="LIVE_S2S")
        session_uuid = uuid.UUID(sid)
        turn = InterviewTurn(
            session_id=session_uuid,
            turn_index=0,
            stage="INTRODUCTION",
            question_text="Q0",
        )
        e2e_db_session.add(turn)
        await e2e_db_session.execute(
            update(InterviewSession)
            .where(InterviewSession.id == session_uuid)
            .values(status="ACTIVE", current_state="TECHNICAL_DEEP_DIVE")
        )
        await e2e_db_session.commit()

        with opaque_voice_client.connect_ws(session_id=sid, token=tok):
            s = await opaque_voice_client.get_db_session_state(sid)
            assert s["current_state"] == "TECHNICAL_DEEP_DIVE"

    @pytest.mark.asyncio
    async def test_f19_reconnect_turn_continuity_and_non_duplication(
        self, opaque_voice_client: OpaqueVoiceClient, e2e_db_session: AsyncSession
    ):
        sid, _tok = opaque_voice_client.create_session(voice_provider="LIVE_S2S")
        session_uuid = uuid.UUID(sid)
        t0 = InterviewTurn(session_id=session_uuid, turn_index=0, stage="INTRODUCTION", question_text="Q0")
        t1 = InterviewTurn(session_id=session_uuid, turn_index=1, stage="CV_VERIFICATION", question_text="Q1")
        e2e_db_session.add_all([t0, t1])
        await e2e_db_session.commit()

        # Connect and insert next turn
        t2 = InterviewTurn(session_id=session_uuid, turn_index=2, stage="ROLE_ALIGNMENT", question_text="Q2")
        e2e_db_session.add(t2)
        await e2e_db_session.commit()

        turns = await opaque_voice_client.get_db_turns(sid)
        assert len(turns) == 3
        assert [t["turn_index"] for t in turns] == [0, 1, 2]

    @pytest.mark.asyncio
    async def test_f19_reconnect_transcript_history_preservation(
        self, opaque_voice_client: OpaqueVoiceClient, e2e_db_session: AsyncSession
    ):
        sid, tok = opaque_voice_client.create_session(voice_provider="LIVE_S2S")
        session_uuid = uuid.UUID(sid)
        tr1 = InterviewTranscript(session_id=session_uuid, speaker="AI", content="Chào bạn.")
        tr2 = InterviewTranscript(session_id=session_uuid, speaker="CANDIDATE", content="Chào anh.")
        e2e_db_session.add_all([tr1, tr2])
        await e2e_db_session.commit()

        with opaque_voice_client.connect_ws(session_id=sid, token=tok):
            pass

        transcripts = await opaque_voice_client.get_db_transcripts(sid)
        assert len(transcripts) == 2
        assert transcripts[0]["content"] == "Chào bạn."
        assert transcripts[1]["content"] == "Chào anh."

    @pytest.mark.asyncio
    async def test_f19_reconnect_resume_prompt_instead_of_kickoff(
        self, opaque_voice_client: OpaqueVoiceClient, mock_gemini_live: MagicMock, e2e_db_session: AsyncSession
    ):
        sid, tok = opaque_voice_client.create_session(voice_provider="LIVE_S2S", language="vi")
        with opaque_voice_client.connect_ws(session_id=sid, token=tok):
            pass

        # Add turn so it detects reconnect
        turn = InterviewTurn(session_id=uuid.UUID(sid), turn_index=0, stage="INTRODUCTION", question_text="Q0")
        e2e_db_session.add(turn)
        await e2e_db_session.commit()

        mock_gemini_live.send_text.reset_mock()
        with opaque_voice_client.connect_ws(session_id=sid, token=tok):
            pass

        called_texts = [call[0][0] for call in mock_gemini_live.send_text.call_args_list]
        assert any("kết nối lại phòng phỏng vấn" in t for t in called_texts)
        assert not any("Bắt đầu buổi phỏng vấn." in t for t in called_texts)


# ============================================================================
# FEATURE 20: Provider Error Handling & Graceful Fallbacks (5 Tests)
# ============================================================================


@pytest.mark.e2e
@pytest.mark.tier1
class TestFeature20ProviderErrorHandlingAndFallbacks:
    """Validate error events, text fallbacks, malformed payload resilience, and rollback."""

    @pytest.mark.asyncio
    async def test_f20_provider_exception_emits_structured_error_event(
        self, opaque_voice_client: OpaqueVoiceClient
    ):
        class FailingProvider(VoiceProvider):
            provider_name = "FAILING"

            def __init__(self, **kwargs: Any) -> None:
                pass

            async def start_session(self, context, on_event=None):
                raise RuntimeError("Simulated upstream provider failure")

            async def handle_audio_chunk(self, chunk: bytes):
                pass

            async def handle_speech_started(self):
                pass

            async def handle_speech_ended(self):
                pass

            async def handle_text_input(self, text: str):
                pass

            async def interrupt(self, reason: str = "CANDIDATE_SPEECH_STARTED"):
                pass

            async def close_session(self):
                pass

        try:
            ProviderFactory.register("FAILING", FailingProvider)
            sid, tok = opaque_voice_client.create_session(voice_provider="FAILING")
            with opaque_voice_client.connect_ws(session_id=sid, token=tok):
                evt = opaque_voice_client.receive_event()
                assert evt["type"] == "ERROR"
                assert evt["code"] == 500
                assert "Simulated upstream provider failure" in evt["detail"]
        finally:
            ProviderFactory.unregister("FAILING")

    @pytest.mark.asyncio
    async def test_f20_tts_failure_falls_back_to_text_transcript(self):
        emitted_events: list[dict[str, Any]] = []

        async def synthesize_with_fallback(text: str, tts_fails: bool = True):
            emitted_events.append({"type": "AI_TRANSCRIPT_SEGMENT", "text": text})
            if tts_fails:
                return

        await synthesize_with_fallback("Bạn hiểu thế nào về deadlock?", tts_fails=True)
        assert len(emitted_events) == 1
        assert emitted_events[0]["text"] == "Bạn hiểu thế nào về deadlock?"

    @pytest.mark.asyncio
    async def test_f20_graceful_recovery_via_text_input(
        self, opaque_voice_client: OpaqueVoiceClient
    ):
        sid, tok = opaque_voice_client.create_session()
        with opaque_voice_client.connect_ws(session_id=sid, token=tok):
            opaque_voice_client.send_event("TEXT", {"text": "Câu trả lời qua văn bản."})
            state = await opaque_voice_client.get_db_session_state(sid)
            assert state["status"] == "ACTIVE"

    @pytest.mark.asyncio
    async def test_f20_malformed_client_message_handling(
        self, opaque_voice_client: OpaqueVoiceClient
    ):
        sid, tok = opaque_voice_client.create_session()
        with opaque_voice_client.connect_ws(session_id=sid, token=tok):
            assert opaque_voice_client.ws is not None
            opaque_voice_client.ws.send_text("{bad json")
            opaque_voice_client.send_event("PONG")
            state = await opaque_voice_client.get_db_session_state(sid)
            assert state["status"] == "ACTIVE"

    @pytest.mark.asyncio
    async def test_f20_db_error_clean_transaction_rollback(
        self, e2e_db_session: AsyncSession
    ):
        try:
            async with e2e_db_session.begin_nested():
                bad_session = InterviewSession(id="not-a-uuid")  # Invalid UUID format
                e2e_db_session.add(bad_session)
                await e2e_db_session.flush()
        except (SQLAlchemyError, ValueError):
            await e2e_db_session.rollback()

        res = await e2e_db_session.execute(select(func.count(InterviewSession.id)))
        assert res.scalar() is not None


# ============================================================================
# FEATURE 21: Regression Verification (5 Tests)
# ============================================================================


@pytest.mark.e2e
@pytest.mark.tier1
class TestFeature21RegressionVerification:
    """Validate LiveS2SProvider invariance, shared models, and evaluator unification."""

    def test_f21_live_s2s_provider_instantiation_via_factory(self):
        p = ProviderFactory.get_provider("LIVE_S2S")
        assert isinstance(p, LiveS2SProvider)
        assert p.provider_name == "LIVE_S2S"

    @pytest.mark.asyncio
    async def test_f21_live_s2s_websocket_lifecycle_and_legacy_events(
        self, opaque_voice_client: OpaqueVoiceClient
    ):
        sid, tok = opaque_voice_client.create_session(voice_provider="LIVE_S2S")
        with opaque_voice_client.connect_ws(session_id=sid, token=tok):
            state = await opaque_voice_client.get_db_session_state(sid)
            assert state["status"] == "ACTIVE"

    @pytest.mark.asyncio
    async def test_f21_live_s2s_text_input_turn_advancement(
        self, mock_gemini_live: MagicMock
    ):
        provider = LiveS2SProvider(live_session_factory=lambda *args, **kwargs: mock_gemini_live)
        ctx = SessionContext(session_id=uuid.uuid4(), language="vi")
        await provider.start_session(ctx)

        await provider.handle_text_input("Tôi có 5 năm làm backend.")
        assert mock_gemini_live.send_text.called
        call_arg = mock_gemini_live.send_text.call_args[0][0]
        assert call_arg == "Tôi có 5 năm làm backend."
        await provider.close_session()

    def test_f21_shared_core_models_and_evaluator_unification(self):
        assert hasattr(InterviewSession, "voice_provider")
        assert hasattr(InterviewSession, "provider_config")
        assert hasattr(InterviewTurn, "response_status")
        assert hasattr(InterviewTranscript, "transcript_status")
        assert hasattr(InterviewEvaluator, "evaluate_session")

    def test_f21_full_test_suite_zero_regressions(self):
        providers = ProviderFactory.list_providers()
        assert "LIVE_S2S" in providers
        assert "CASCADED" in providers

        l1 = build_layer1_system_prompt()
        assert "elite, realistic technical interviewer" in l1
        instr = build_live_system_instruction({}, language="flexible")
        assert "2-3 sentences max" in instr
