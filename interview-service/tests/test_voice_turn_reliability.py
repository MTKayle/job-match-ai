"""Regression tests for transcript boundaries and completed-response barge-in."""

from __future__ import annotations

import asyncio
import uuid
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.voice.adapters.llm.base import LLMAdapter
from app.voice.adapters.stt.base import STTAdapter, TranscriptChunk
from app.voice.adapters.tts.base import AudioSegment, TTSAdapter
from app.voice.base import SessionContext, VoiceEventType
from app.voice.orchestrator import InterviewOrchestrator
from app.voice.providers.cascaded import CascadedVoiceProvider


class _LLM(LLMAdapter):
    model_name = "test"

    async def generate(self, prompt: str) -> str:
        return "Câu hỏi kiểm tra?"

    async def generate_streaming(self, prompt: str):
        yield "Câu hỏi kiểm tra?"

    async def generate_structured(self, prompt: str, schema: type):
        return schema.model_construct()


class _TTS(TTSAdapter):
    model_name = "test"

    async def synthesize_streaming(self, text: str, **kwargs):
        yield AudioSegment("test", text, b"audio", is_last=True)

    async def cancel(self) -> None:
        return None

    async def close(self) -> None:
        return None


@pytest.mark.asyncio
async def test_completed_response_is_not_interrupted_by_the_next_answer() -> None:
    orchestrator = InterviewOrchestrator(
        SessionContext(session_id=uuid.uuid4()),
        llm_adapter=_LLM(),
        tts_adapter=_TTS(),
    )
    with patch("app.ai.turn_manager.TurnManager.start_or_get_turn", new_callable=AsyncMock) as start_turn, \
         patch("app.ai.turn_manager.TurnManager.record_transcript", new_callable=AsyncMock), \
         patch("app.ai.turn_manager.TurnManager.update_turn_question", new_callable=AsyncMock):
        start_turn.return_value = MagicMock(id=uuid.uuid4())
        await orchestrator.start_interview()
        assert orchestrator._current_generation_task is not None
        await orchestrator._current_generation_task

    assert orchestrator._current_response_id is None
    await orchestrator.handle_interrupt("CANDIDATE_SPEECH_STARTED")
    assert orchestrator.is_interrupted is False


@pytest.mark.asyncio
async def test_duplicate_speech_end_is_forwarded_only_once() -> None:
    stt = MagicMock(spec=STTAdapter)
    stt.start_stream = AsyncMock()
    stt.signal_speech_started = AsyncMock()
    stt.signal_speech_ended = AsyncMock()
    stt.close = AsyncMock()

    async def _stream():
        if False:
            yield TranscriptChunk(text="", is_final=False)

    stt.receive_transcripts = MagicMock(side_effect=_stream)
    provider = CascadedVoiceProvider(stt_adapter=stt, llm_adapter=_LLM(), tts_adapter=_TTS())
    await provider.start_session(SessionContext(session_id=uuid.uuid4()), AsyncMock())
    await provider.handle_speech_started()
    await provider.handle_speech_ended()
    await provider.handle_speech_ended()
    stt.signal_speech_ended.assert_awaited_once()
    await provider.close_session()
