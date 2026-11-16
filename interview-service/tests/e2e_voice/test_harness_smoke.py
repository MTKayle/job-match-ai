"""Smoke tests for E2E Voice Test Harness & Infrastructure (Milestone M_E2E_0)."""

from __future__ import annotations

import pytest

from tests.e2e_voice.helpers.audio_fixtures import (
    generate_paused_speech,
    generate_pcm_silence,
    generate_pcm_sine,
    generate_speech_simulation,
)
from tests.e2e_voice.helpers.mock_adapters import (
    MockLLMAdapter,
    MockSTTAdapter,
    MockTTSAdapter,
)
from tests.e2e_voice.helpers.opaque_client import OpaqueVoiceClient


@pytest.mark.e2e
class TestHarnessAudioFixtures:
    """Validate synthetic PCM audio generators."""

    def test_sine_generator_length_and_format(self):
        # 500ms at 16kHz = 8000 samples = 16000 bytes (16-bit mono)
        pcm = generate_pcm_sine(duration_ms=500, freq=440, sample_rate=16000)
        assert len(pcm) == 16000
        assert len(pcm) % 2 == 0
        assert any(b != 0 for b in pcm)

    def test_silence_generator_format(self):
        # 250ms at 16kHz = 4000 samples = 8000 bytes of zeros
        silence = generate_pcm_silence(duration_ms=250, sample_rate=16000)
        assert len(silence) == 8000
        assert all(b == 0 for b in silence)

    def test_speech_simulation_has_energy(self):
        # 1000ms at 16kHz = 32000 bytes
        speech = generate_speech_simulation(duration_ms=1000, sample_rate=16000)
        assert len(speech) == 32000
        # Must have significant non-zero energy
        non_zero = sum(1 for b in speech if b != 0)
        assert non_zero > len(speech) * 0.8

    def test_paused_speech_composition(self):
        # 300ms speech + 200ms pause + 300ms speech = 800ms total = 25600 bytes
        paused = generate_paused_speech(speech_ms=300, pause_ms=200, sample_rate=16000)
        assert len(paused) == (300 + 200 + 300) * 16 * 2


@pytest.mark.e2e
class TestHarnessMockAdapters:
    """Validate deterministic offline adapters."""

    @pytest.mark.asyncio
    async def test_mock_stt_adapter_lifecycle(self):
        stt = MockSTTAdapter(scripted_transcripts=["Xin chào, tôi là ứng viên."], auto_emit_on_speech_end=True)
        await stt.send_audio(generate_pcm_sine(100))
        assert len(stt.received_audio_chunks) == 1

        await stt.signal_speech_started()
        assert stt.speech_start_events == 1

        await stt.signal_speech_ended()
        assert stt.speech_end_events == 1

        await stt.close()

        chunks = []
        async for chunk in stt.start_stream():
            chunks.append(chunk)

        assert len(chunks) >= 1
        assert any(c.is_final and "Xin chào" in c.text for c in chunks)

    @pytest.mark.asyncio
    async def test_mock_llm_adapter_streaming(self):
        llm = MockLLMAdapter(scripted_responses=["Đây là câu hỏi phỏng vấn số một."])
        tokens = []
        async for token in llm.generate_stream("Prompt test"):
            tokens.append(token)

        full_text = "".join(tokens)
        assert "phỏng vấn" in full_text
        assert len(llm.generated_prompts) == 1

    @pytest.mark.asyncio
    async def test_mock_tts_adapter_synthesis_and_cancellation(self):
        tts = MockTTSAdapter(segment_duration_ms=50, sample_rate=24000)
        segments = []
        async for seg in tts.synthesize_stream("Chào bạn."):
            segments.append(seg)
            if len(segments) == 1:
                await tts.cancel()

        # Due to cancel after 1 segment, total segments yielded should be 1
        assert len(segments) == 1
        assert segments[0].sample_rate == 24000
        assert len(segments[0].chunk) > 0
        assert tts.cancel_count == 1


@pytest.mark.e2e
class TestHarnessOpaqueClientSmoke:
    """Validate OpaqueVoiceClient REST session creation, WebSocket connection, and DB inspection."""

    @pytest.mark.asyncio
    async def test_session_provisioning_and_db_state(self, opaque_voice_client: OpaqueVoiceClient):
        # 1. Provision session via REST
        session_id, token = opaque_voice_client.create_session(
            job_title="Senior Python Architect",
            seniority="SENIOR",
            voice_provider="CASCADED",
        )

        assert session_id is not None
        assert token is not None
        assert len(token) > 10

        # 2. Inspect session in database
        state = await opaque_voice_client.get_db_session_state(session_id)
        assert state is not None
        assert str(state["id"]) == session_id
        assert state["status"] == "PENDING"
        assert state["current_state"] == "INTRODUCTION"
        assert state["session_token"] == token

    @pytest.mark.asyncio
    async def test_websocket_connection_and_activation(self, opaque_voice_client: OpaqueVoiceClient):
        # 1. Provision session
        session_id, token = opaque_voice_client.create_session(
            job_title="DevOps Engineer",
            seniority="MID",
        )

        # 2. Connect via WebSocket
        with opaque_voice_client.connect_ws(session_id=session_id, token=token):
            # 3. Connection transitions PENDING to ACTIVE
            state = await opaque_voice_client.get_db_session_state(session_id)
            assert state is not None
            assert state["status"] == "ACTIVE"
            assert state["started_at"] is not None

    @pytest.mark.asyncio
    async def test_audio_and_event_transmission(self, opaque_voice_client: OpaqueVoiceClient):
        session_id, token = opaque_voice_client.create_session()

        with opaque_voice_client.connect_ws(session_id=session_id, token=token):
            # Transmit PCM audio
            pcm = generate_pcm_sine(duration_ms=100, freq=440)
            opaque_voice_client.send_pcm_audio(pcm)

            # Transmit control events
            opaque_voice_client.send_event("SPEECH_STARTED")
            opaque_voice_client.send_event("SPEECH_ENDED")

            # Verify turns and transcripts queries execute cleanly on DB
            turns = await opaque_voice_client.get_db_turns(session_id)
            assert isinstance(turns, list)

            transcripts = await opaque_voice_client.get_db_transcripts(session_id)
            assert isinstance(transcripts, list)
