"""Tests for InterviewOrchestrator, LLM Adapter, Edge TTS, SentenceSegmenter, and Barge-In (Milestones M4 & M5)."""

from __future__ import annotations

import asyncio
import uuid
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.ai.state_machine import InterviewStage
from app.voice.adapters.llm.base import LLMAdapter
from app.voice.adapters.llm.gemini_flash import GeminiFlashLLMAdapter
from app.voice.adapters.tts.base import AudioSegment, SentenceSegmenter, TTSAdapter
from app.voice.adapters.tts.edge_tts import EdgeTTSAdapter
from app.voice.base import SessionContext, VoiceEvent, VoiceEventType
from app.voice.orchestrator import InterviewOrchestrator
from app.voice.providers.cascaded import CascadedVoiceProvider


class MockLLM(LLMAdapter):
    model_name = "mock-llm"

    def __init__(self, responses: list[str] | None = None) -> None:
        self.responses = responses or ["Chào bạn. Rất vui được gặp bạn hôm nay. Hãy giới thiệu về bản thân bạn."]
        self.call_count = 0

    async def generate(self, prompt: str) -> str:
        resp = self.responses[min(self.call_count, len(self.responses) - 1)]
        self.call_count += 1
        return resp

    async def generate_streaming(self, prompt: str):
        full_text = await self.generate(prompt)
        for token in full_text.split(" "):
            yield token + " "

    async def generate_structured(self, prompt: str, schema: type):
        return schema.model_construct()


class MockTTS(TTSAdapter):
    model_name = "mock-tts"

    def __init__(self) -> None:
        self.cancelled = False
        self.synthesize_calls: list[str] = []

    async def synthesize_streaming(self, text: str, *, voice: str = "", language: str = "vi-VN"):
        self.synthesize_calls.append(text)
        yield AudioSegment(
            segment_id="seg_test",
            text=text,
            audio_data=b"\x01\x02\x03\x04",
            is_last=False,
        )
        yield AudioSegment(
            segment_id="seg_test",
            text=text,
            audio_data=b"",
            is_last=True,
        )

    async def synthesize(self, text: str, *, voice: str = "", language: str = "vi-VN") -> bytes:
        return b"\x01\x02\x03\x04"

    async def cancel(self) -> None:
        self.cancelled = True

    async def close(self) -> None:
        self.cancelled = True


class TestSentenceSegmenter:
    """Verifies SentenceSegmenter splits stream correctly for low-latency TTS."""

    def test_single_sentence_with_period(self) -> None:
        seg = SentenceSegmenter(min_sentence_len=10)
        tokens = ["Xin ", "chào ", "bạn. ", "Rất ", "vui ", "gặp ", "bạn."]
        completed = []
        for t in tokens:
            completed.extend(seg.add_token(t))
        completed.extend(seg.flush())

        assert len(completed) == 2
        assert completed[0] == "Xin chào bạn."
        assert completed[1] == "Rất vui gặp bạn."

    def test_question_mark_and_exclamation(self) -> None:
        seg = SentenceSegmenter(min_sentence_len=5)
        tokens = ["Bạn ", "có ", "kinh ", "nghiệm ", "gì? ", "Tuyệt ", "vời!"]
        completed = []
        for t in tokens:
            completed.extend(seg.add_token(t))
        completed.extend(seg.flush())

        assert len(completed) == 2
        assert completed[0] == "Bạn có kinh nghiệm gì?"
        assert completed[1] == "Tuyệt vời!"

    def test_flush_without_trailing_punctuation(self) -> None:
        seg = SentenceSegmenter()
        seg.add_token("Câu này không có chấm cuối")
        flushed = seg.flush()
        assert flushed == ["Câu này không có chấm cuối"]


class TestEdgeTTSAdapter:
    """Verifies EdgeTTSAdapter synthesis and streaming."""

    @pytest.mark.asyncio
    async def test_edge_tts_synthesize_bytes(self) -> None:
        adapter = EdgeTTSAdapter()
        audio_bytes = await adapter.synthesize("Chào bạn", language="vi-VN")
        assert len(audio_bytes) > 0
        assert isinstance(audio_bytes, bytes)

    @pytest.mark.asyncio
    async def test_edge_tts_synthesize_streaming(self) -> None:
        adapter = EdgeTTSAdapter()
        segments = []
        async for seg in adapter.synthesize_streaming("Chào bạn", language="vi-VN"):
            segments.append(seg)
        assert len(segments) > 0
        assert segments[-1].is_last is True



class TestGeminiFlashLLMAdapter:
    """Verifies GeminiFlashLLMAdapter fallback and streaming interface."""

    @pytest.mark.asyncio
    async def test_streaming_generation_mock_mode(self) -> None:
        adapter = GeminiFlashLLMAdapter(model_name="gemini-3.5-flash-lite", api_key="")
        tokens = []
        async for t in adapter.generate_streaming("Giới thiệu bản thân"):
            tokens.append(t)
        full_text = "".join(tokens)
        assert len(tokens) > 0
        assert "kinh nghiệm" in full_text or "chia sẻ" in full_text


class TestInterviewOrchestrator:
    """Verifies InterviewOrchestrator turn lifecycle, State progression, and Barge-In."""

    @pytest.mark.asyncio
    async def test_initial_turn_emission(self) -> None:
        sid = uuid.uuid4()
        ctx = SessionContext(
            session_id=sid,
            has_cv=True,
            language="vi",
            max_questions=5,
            snapshot_data={"job": {"title": "Backend Dev", "level": "SENIOR"}},
        )
        events: list[VoiceEvent] = []

        async def capture_event(e: VoiceEvent) -> None:
            events.append(e)

        mock_llm = MockLLM(["Chào bạn, hãy kể về dự án nổi bật nhất trong CV của bạn."])
        mock_tts = MockTTS()

        orchestrator = InterviewOrchestrator(
            context=ctx,
            on_event=capture_event,
            llm_adapter=mock_llm,
            tts_adapter=mock_tts,
        )

        with patch("app.ai.turn_manager.TurnManager.start_or_get_turn", new_callable=AsyncMock) as mock_turn, \
             patch("app.ai.turn_manager.TurnManager.record_transcript", new_callable=AsyncMock), \
             patch("app.ai.turn_manager.TurnManager.update_turn_question", new_callable=AsyncMock), \
             patch("app.ai.turn_manager.TurnManager.complete_turn", new_callable=AsyncMock):
            mock_turn.return_value = MagicMock(id=uuid.uuid4())
            await orchestrator.start_interview()
            if orchestrator._current_generation_task:
                await orchestrator._current_generation_task

        event_types = [e.type for e in events]
        assert VoiceEventType.AI_THINKING in event_types
        assert VoiceEventType.AI_TRANSCRIPT_SEGMENT in event_types
        assert VoiceEventType.AI_AUDIO_CHUNK in event_types
        assert VoiceEventType.AI_RESPONSE_COMPLETED in event_types

    @pytest.mark.asyncio
    async def test_turn_progression_and_state_updating(self) -> None:
        sid = uuid.uuid4()
        ctx = SessionContext(
            session_id=sid,
            has_cv=True,
            language="vi",
            max_questions=3,
            snapshot_data={"job": {"title": "Backend Dev", "level": "MID_LEVEL"}},
        )
        events: list[VoiceEvent] = []

        async def capture_event(e: VoiceEvent) -> None:
            events.append(e)

        mock_llm = MockLLM(["Câu hỏi tiếp theo về microservices."])
        mock_tts = MockTTS()

        orchestrator = InterviewOrchestrator(
            context=ctx,
            on_event=capture_event,
            llm_adapter=mock_llm,
            tts_adapter=mock_tts,
        )

        with patch("app.ai.turn_manager.TurnManager.start_or_get_turn", new_callable=AsyncMock) as mock_turn, \
             patch("app.ai.turn_manager.TurnManager.record_transcript", new_callable=AsyncMock), \
             patch("app.ai.turn_manager.TurnManager.update_turn_question", new_callable=AsyncMock), \
             patch("app.ai.turn_manager.TurnManager.complete_turn", new_callable=AsyncMock):
            mock_turn.return_value = MagicMock(id=uuid.uuid4())

            # Candidate answers turn 1
            await orchestrator.on_candidate_turn_complete("Tôi đã xây dựng hệ thống thanh toán với Kafka.")
            if orchestrator._current_generation_task:
                await orchestrator._current_generation_task

        # Check state transitioned to TECHNICAL_DEEP_DIVE
        state_events = [e for e in events if e.type == VoiceEventType.STATE_UPDATED]
        assert len(state_events) > 0
        assert state_events[0].data["current_state"] == InterviewStage.TECHNICAL_DEEP_DIVE

    @pytest.mark.asyncio
    async def test_barge_in_interruption_cancels_ai_stream(self) -> None:
        sid = uuid.uuid4()
        ctx = SessionContext(
            session_id=sid,
            has_cv=True,
            language="vi",
            max_questions=5,
        )
        events: list[VoiceEvent] = []

        async def capture_event(e: VoiceEvent) -> None:
            events.append(e)

        mock_llm = MockLLM(["Một câu hỏi rất dài đang được sinh ra để kiểm tra ngắt lời."])
        mock_tts = MockTTS()

        orchestrator = InterviewOrchestrator(
            context=ctx,
            on_event=capture_event,
            llm_adapter=mock_llm,
            tts_adapter=mock_tts,
        )

        with patch("app.ai.turn_manager.TurnManager.start_or_get_turn", new_callable=AsyncMock) as mock_turn, \
             patch("app.ai.turn_manager.TurnManager.record_transcript", new_callable=AsyncMock), \
             patch("app.ai.turn_manager.TurnManager.update_turn_question", new_callable=AsyncMock), \
             patch("app.ai.turn_manager.TurnManager.complete_turn", new_callable=AsyncMock):
            mock_turn.return_value = MagicMock(id=uuid.uuid4())
            await orchestrator.start_interview()
            # Interrupt immediately
            await orchestrator.handle_interrupt("CANDIDATE_SPEECH_STARTED")

        assert orchestrator.is_interrupted is True
        assert mock_tts.cancelled is True
        event_types = [e.type for e in events]
        assert VoiceEventType.AI_RESPONSE_INTERRUPTED in event_types


class TestCascadedVoiceProviderIntegration:
    """Verifies CascadedVoiceProvider end-to-end integration with Orchestrator."""

    @pytest.mark.asyncio
    async def test_cascaded_provider_full_turn_coordination(self) -> None:
        mock_stt = AsyncMock()
        mock_stt.start_stream = AsyncMock()
        mock_stt.close = AsyncMock()
        mock_stt.send_audio = AsyncMock()
        mock_stt.signal_speech_started = AsyncMock()
        mock_stt.signal_speech_ended = AsyncMock()

        async def _empty_stream():
            if False:
                yield

        mock_stt.receive_transcripts = MagicMock(side_effect=_empty_stream)
        mock_llm = MockLLM(["Bạn có câu hỏi gì không?"])
        mock_tts = MockTTS()

        provider = CascadedVoiceProvider(
            stt_adapter=mock_stt,
            llm_adapter=mock_llm,
            tts_adapter=mock_tts,
        )
        assert provider.provider_name == "CASCADED"

        ctx = SessionContext(
            session_id=uuid.uuid4(),
            snapshot_data={"job": {"title": "Dev"}},
            is_initial_start=False,
        )
        events: list[VoiceEvent] = []

        await provider.start_session(ctx, on_event=lambda e: events.append(e) or asyncio.sleep(0))
        assert provider.orchestrator is not None

        # Verify candidate audio and VAD forwarding
        await provider.handle_audio_chunk(b"\x01\x02")
        mock_stt.send_audio.assert_called_once_with(b"\x01\x02")

        await provider.handle_speech_started()
        mock_stt.signal_speech_started.assert_called_once()

        await provider.handle_speech_ended()
        mock_stt.signal_speech_ended.assert_called_once()

        # Verify candidate text input drives orchestrator without NotImplementedError
        with patch("app.ai.turn_manager.TurnManager.start_or_get_turn", new_callable=AsyncMock), \
             patch("app.ai.turn_manager.TurnManager.record_transcript", new_callable=AsyncMock), \
             patch("app.ai.turn_manager.TurnManager.update_turn_question", new_callable=AsyncMock), \
             patch("app.ai.turn_manager.TurnManager.complete_turn", new_callable=AsyncMock):
            await provider.handle_text_input("Tôi có 3 năm kinh nghiệm với Python.")
            await asyncio.sleep(0.05)

        await provider.close_session()
        mock_stt.close.assert_called_once()
        assert mock_tts.cancelled is True


class TestSharedCoreContractParity:
    """Verifies that Text Interview engine and Cascaded Orchestrator share 100% parity in State transitions."""

    def test_state_transition_parity_with_cv(self) -> None:
        from app.ai.turn_manager import determine_stage_for_turn

        ctx = SessionContext(session_id=uuid.uuid4(), has_cv=True, max_questions=5)
        orchestrator = InterviewOrchestrator(context=ctx)

        for turn_idx in range(1, 6):
            orchestrator.current_question_number = turn_idx
            orchestrator_stage = orchestrator._compute_next_state()
            text_engine_stage = determine_stage_for_turn(has_cv=True, turn_index=turn_idx, max_questions=5)
            assert orchestrator_stage == text_engine_stage, (
                f"Turn {turn_idx} stage mismatch: orchestrator={orchestrator_stage}, text={text_engine_stage}"
            )

    def test_state_transition_parity_pure_jd(self) -> None:
        from app.ai.turn_manager import determine_stage_for_turn

        ctx = SessionContext(session_id=uuid.uuid4(), has_cv=False, max_questions=5)
        orchestrator = InterviewOrchestrator(context=ctx)

        for turn_idx in range(1, 6):
            orchestrator.current_question_number = turn_idx
            orchestrator_stage = orchestrator._compute_next_state()
            text_engine_stage = determine_stage_for_turn(has_cv=False, turn_index=turn_idx, max_questions=5)
            assert orchestrator_stage == text_engine_stage, (
                f"Turn {turn_idx} Pure JD mismatch: orchestrator={orchestrator_stage}, text={text_engine_stage}"
            )

