"""Interview Orchestrator for Cascaded Voice Provider.

Bridges Shared Interview Core (State Machine, 5-Layer Prompt, Evaluator, Evidence)
with streaming LLM and TTS pipeline to conduct end-to-end voice interviews.
"""

from __future__ import annotations

import asyncio
import hashlib
import logging
import time
import uuid
from collections.abc import Awaitable, Callable
from typing import Any
from uuid import UUID

from app.ai.evaluator import InterviewEvaluator
from app.ai.prompt_composer import compose_voice_turn_prompt
from app.ai.scenario_resolver import ScenarioResolver
from app.ai.state_machine import InterviewStage, StateTransitionEngine
from app.ai.turn_manager import SessionTurnTracker, TurnManager
from app.voice.adapters import create_llm, create_tts
from app.voice.adapters.llm.base import LLMAdapter
from app.voice.adapters.tts.base import SentenceSegmenter, TTSAdapter
from app.voice.base import SessionContext, VoiceEvent, VoiceEventType

logger = logging.getLogger(__name__)


class InterviewOrchestrator:
    """Coordinates turn progression, prompt composition, LLM streaming, and TTS synthesis."""

    def __init__(
        self,
        context: SessionContext,
        on_event: Callable[[VoiceEvent], Awaitable[None]] | None = None,
        llm_adapter: LLMAdapter | None = None,
        tts_adapter: TTSAdapter | None = None,
    ) -> None:
        self.context = context
        self.on_event = on_event
        self.session_id: UUID = context.db_session_id
        self.has_cv = context.has_cv
        self.max_questions = context.max_questions
        self.language = context.language

        # Initialize LLM & TTS adapters
        self.llm = llm_adapter or create_llm()
        self.tts = tts_adapter or create_tts()
        self.segmenter = SentenceSegmenter()

        # Shared Core components
        self.tracker = SessionTurnTracker(
            session_id=self.session_id,
            has_cv=self.has_cv,
            max_questions=self.max_questions,
            language=self.language,
            required_skills=context.required_skills,
            initial_turn_index=context.current_question_number,
        )
        self.current_state: str = (
            context.current_state
            if context.current_state and context.current_state != InterviewStage.INTRODUCTION
            else (InterviewStage.CV_VERIFICATION if self.has_cv else InterviewStage.TECHNICAL_DEEP_DIVE)
        )

        # Runtime state & cancellation tracking (hydrated from context on reconnect)
        self.turns_in_state: int = context.turns_in_state
        self.followups_in_state: int = context.followups_in_state
        self.current_question_number: int = context.current_question_number
        self.is_interrupted: bool = False
        self.is_completed: bool = False

        self._current_response_id: str | None = None
        self._current_generation_task: asyncio.Task | None = None
        self._active_tts_tasks: list[asyncio.Task] = []
        self._history: list[dict[str, Any]] = list(context.history)
        self.turn_metrics: list[dict[str, Any]] = []

    async def emit(self, event: VoiceEvent) -> None:
        """Helper to emit VoiceEvents to WebSocket Gateway."""
        if self.on_event is not None:
            try:
                await self.on_event(event)
            except Exception as exc:
                logger.warning("Error emitting VoiceEvent %s: %s", event.type, exc)

    async def start_interview(self) -> None:
        """Kick off initial turn when session starts for the first time."""
        await self.tracker.init_turn()
        response_id = f"resp_{uuid.uuid4().hex[:12]}"
        self._current_response_id = response_id

        # Initial turn prompt
        prompt = compose_voice_turn_prompt(
            snapshot_data=self.context.snapshot_data,
            current_state=self.current_state,
            history=[],
            current_question_number=1,
            turns_in_state=0,
            followups_in_state=0,
            has_cv=self.has_cv,
            language=self.language,
        )

        logger.info(
            "Orchestrator starting initial turn: session=%s state=%s resp=%s",
            self.session_id,
            self.current_state,
            response_id,
        )

        self.is_interrupted = False
        self._current_generation_task = asyncio.create_task(
            self._stream_response_pipeline(response_id=response_id, prompt=prompt, is_initial=True)
        )

    async def on_candidate_turn_complete(self, transcript: str) -> None:
        """Process candidate final answer, update state, and stream AI question."""
        clean_text = transcript.strip()
        if not clean_text:
            logger.debug("Candidate final transcript empty, ignoring.")
            return

        logger.info(
            "Candidate answered turn %d: '%s' (state=%s)",
            self.current_question_number,
            clean_text[:60],
            self.current_state,
        )

        # 1. Record candidate transcript in tracker and DB
        await self.tracker.on_candidate_transcript(clean_text)
        await self.tracker.flush_candidate_transcript()

        # 2. Extract and record evidence for required skills
        if self.context.required_skills and self.tracker.current_turn_id:
            try:
                await TurnManager.extract_and_record_evidence(
                    session_id=self.session_id,
                    turn_id=self.tracker.current_turn_id,
                    answer_text=clean_text,
                    target_skills=self.context.required_skills,
                )
            except Exception as ev_err:
                logger.warning("Evidence extraction warning: %s", ev_err)

        # 3. Finalize current turn in DB
        await self.tracker.finalize_current_turn()

        # Check if interview question budget reached
        if self.current_question_number >= self.max_questions:
            self.current_state = InterviewStage.CLOSING
            await self.emit(
                VoiceEvent(
                    type=VoiceEventType.STATE_UPDATED,
                    data={"previous_state": self.current_state, "current_state": InterviewStage.CLOSING},
                )
            )

        # 4. Advance turn index & update state progression
        self.current_question_number += 1
        self.turns_in_state += 1

        next_stage = self._compute_next_state()
        if next_stage != self.current_state:
            prev_state = self.current_state
            self.current_state = next_stage
            self.turns_in_state = 0
            self.followups_in_state = 0
            await self.emit(
                VoiceEvent(
                    type=VoiceEventType.STATE_UPDATED,
                    data={"previous_state": prev_state, "current_state": next_stage},
                )
            )

        # Check if we should conclude session
        if self.current_state == InterviewStage.COMPLETED or self.current_question_number > self.max_questions + 1:
            self.is_completed = True
            await self.emit(
                VoiceEvent(
                    type=VoiceEventType.SESSION_COMPLETED,
                    data={"session_id": str(self.session_id)},
                )
            )
            return

        # 5. Initialize next turn in DB
        await self.tracker.init_turn()

        # 6. Compose 5-layer voice prompt
        response_id = f"resp_{uuid.uuid4().hex[:12]}"
        self._current_response_id = response_id

        prompt = compose_voice_turn_prompt(
            snapshot_data=self.context.snapshot_data,
            current_state=self.current_state,
            history=self._history,
            current_question_number=self.current_question_number,
            turns_in_state=self.turns_in_state,
            followups_in_state=self.followups_in_state,
            has_cv=self.has_cv,
            language=self.language,
        )

        # 7. Start AI generation pipeline
        self.is_interrupted = False
        self._current_generation_task = asyncio.create_task(
            self._stream_response_pipeline(response_id=response_id, prompt=prompt, is_initial=False)
        )

    def _compute_next_state(self) -> str:
        """Evaluate progression through 9 canonical stages using Shared Interview Core."""
        from app.ai.turn_manager import determine_stage_for_turn

        return determine_stage_for_turn(
            has_cv=self.has_cv,
            turn_index=self.current_question_number,
            max_questions=self.max_questions,
        )

    async def _stream_response_pipeline(
        self,
        response_id: str,
        prompt: str,
        is_initial: bool = False,
    ) -> None:
        """Stream LLM tokens -> Sentence Segmenter -> TTS Audio chunks -> WebSocket.

        Architecture: 3-stage parallel pipeline (LLM | TTS prefetch | Audio emit)
        --------------------------------------------------------------------------
        Stage 1 — LLM Producer:
            Streams tokens, segments into sentences, pushes to ``sentence_queue``.
            First sentence ready in ~1 s.

        Stage 2 — TTS Prefetcher:
            Pulls sentences from ``sentence_queue`` and immediately launches an
            asyncio.Task for each TTS call — WITHOUT waiting for the previous
            Task to finish.  Tasks are pushed (in order) into ``tts_future_queue``
            as (sentence, segment_id, task) tuples.

            Effect: sentence-2 TTS starts ~0.1 s after sentence-1 TTS, so by
            the time sentence-1 audio has finished playing on the browser
            (~2-3 s), sentence-2 audio is already synthesised and waiting.

        Stage 3 — Audio Emitter:
            Pulls (sentence, segment_id, task) from ``tts_future_queue`` in
            FIFO order, awaits each task, then emits the transcript event and
            binary audio frame.  Order is preserved automatically because tasks
            are enqueued in sentence order.

        Result: inter-sentence gap drops from ~3-4 s (full TTS synthesis time)
        to near-zero (only WebSocket round-trip + browser decode queue), which
        eliminates the audible 1-2 s pause between consecutive sentences.
        """
        _SENTINEL = object()  # typed sentinel shared across queues

        # sentence_queue: str sentences or _SENTINEL
        sentence_queue: asyncio.Queue = asyncio.Queue(maxsize=32)
        # tts_future_queue: (sentence: str, segment_id: str, task: asyncio.Task) or _SENTINEL
        tts_future_queue: asyncio.Queue = asyncio.Queue(maxsize=32)

        t_start = time.monotonic()
        t_first_token: float | None = None
        prompt_hash = hashlib.sha256(prompt.encode("utf-8")).hexdigest()[:12]
        state_before = self.current_state

        # Signal that AI is reasoning
        await self.emit(
            VoiceEvent(
                type=VoiceEventType.AI_THINKING,
                data={"status": "thinking"},
                response_id=response_id,
            )
        )

        full_response_text: list[str] = []
        spoken_segments: list[str] = []
        llm_error: list[Exception] = []

        # ------------------------------------------------------------------
        # Stage 1 — LLM Producer
        # ------------------------------------------------------------------
        async def _llm_producer() -> None:
            nonlocal t_first_token
            try:
                async for token in self.llm.generate_streaming(prompt):
                    if t_first_token is None:
                        t_first_token = time.monotonic()

                    if self.is_interrupted or self._current_response_id != response_id:
                        logger.info("LLM generation halted by barge-in for response %s", response_id)
                        break

                    full_response_text.append(token)
                    for sentence in self.segmenter.add_token(token):
                        if self.is_interrupted or self._current_response_id != response_id:
                            break
                        await sentence_queue.put(sentence)

                # Flush remaining buffer
                if not self.is_interrupted and self._current_response_id == response_id:
                    for sentence in self.segmenter.flush():
                        await sentence_queue.put(sentence)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                llm_error.append(exc)
                logger.error("LLM producer error: %s", exc, exc_info=True)
            finally:
                await sentence_queue.put(_SENTINEL)

        # ------------------------------------------------------------------
        # Stage 2 — TTS Prefetcher (launches TTS tasks without waiting)
        # ------------------------------------------------------------------
        async def _tts_prefetcher() -> None:
            try:
                while True:
                    item = await sentence_queue.get()
                    if item is _SENTINEL:
                        break
                    sentence: str = item
                    if self.is_interrupted or self._current_response_id != response_id:
                        # Drain remaining sentences without synthesizing
                        while True:
                            try:
                                nxt = sentence_queue.get_nowait()
                                if nxt is _SENTINEL:
                                    break
                            except asyncio.QueueEmpty:
                                await asyncio.sleep(0.05)
                        break

                    segment_id = f"seg_{uuid.uuid4().hex[:8]}"
                    clean = sentence.strip()

                    # Launch TTS immediately — do NOT await; push future to emitter.
                    async def _do_tts(text: str) -> bytes:
                        result = b""
                        async for seg in self.tts.synthesize_streaming(text, language=self.language):
                            if seg.audio_data and seg.audio_data != b"\x00" * 320:
                                result = seg.audio_data
                            break
                        return result

                    tts_task = asyncio.create_task(_do_tts(clean))
                    self._active_tts_tasks.append(tts_task)
                    await tts_future_queue.put((clean, segment_id, tts_task))
            finally:
                await tts_future_queue.put(_SENTINEL)

        # ------------------------------------------------------------------
        # Stage 3 — Audio Emitter (awaits tasks in order, emits audio)
        # ------------------------------------------------------------------
        async def _audio_emitter() -> None:
            while True:
                item = await tts_future_queue.get()
                if item is _SENTINEL:
                    break
                clean_sentence, segment_id, tts_task = item

                if self.is_interrupted or self._current_response_id != response_id:
                    tts_task.cancel()
                    # Drain remaining futures
                    while True:
                        try:
                            nxt = tts_future_queue.get_nowait()
                            if nxt is _SENTINEL:
                                break
                            _, _, t = nxt
                            t.cancel()
                        except asyncio.QueueEmpty:
                            await asyncio.sleep(0.05)
                    break

                spoken_segments.append(clean_sentence)

                # Now await the pre-launched TTS task
                try:
                    mp3_bytes = await tts_task
                except asyncio.CancelledError:
                    break
                except Exception as exc:
                    logger.warning("TTS task failed for segment %s: %s", segment_id, exc)
                    mp3_bytes = b""

                if self.is_interrupted or self._current_response_id != response_id:
                    break

                # Emit transcript segment synchronized with audio readiness
                # (prevents awkward 5s silence where text is shown before audio arrives)
                await self.emit(
                    VoiceEvent(
                        type=VoiceEventType.AI_TRANSCRIPT_SEGMENT,
                        data={"text": clean_sentence, "segment_id": segment_id},
                        response_id=response_id,
                        segment_id=segment_id,
                    )
                )

                if mp3_bytes and not self.is_interrupted and self._current_response_id == response_id:
                    await self.emit(
                        VoiceEvent(
                            type=VoiceEventType.AI_AUDIO_CHUNK,
                            data={
                                "segment_id": segment_id,
                                "response_id": response_id,
                                "is_last": True,
                            },
                            audio=mp3_bytes,
                            response_id=response_id,
                            segment_id=segment_id,
                        )
                    )

        try:
            # All 3 stages run concurrently.
            producer_task = asyncio.create_task(_llm_producer())
            prefetch_task = asyncio.create_task(_tts_prefetcher())
            emitter_task = asyncio.create_task(_audio_emitter())

            await asyncio.gather(producer_task, prefetch_task, emitter_task)

            t_end = time.monotonic()
            ttft_ms = (t_first_token - t_start) * 1000 if t_first_token else 0.0
            total_latency_ms = (t_end - t_start) * 1000

            # Propagate LLM errors if any
            if llm_error:
                raise llm_error[0]

            # Check if turn completed normally
            complete_text = "".join(full_response_text).strip()
            if not self.is_interrupted and self._current_response_id == response_id:
                await self.tracker.on_ai_transcript(complete_text)
                await self.tracker.flush_ai_transcript()

                # Add to runtime history for subsequent turn prompts
                self._history.append({
                    "question": complete_text,
                    "question_type": "TECHNICAL",
                    "stage": self.current_state,
                })

                metric = {
                    "turn": self.current_question_number,
                    "response_id": response_id,
                    "prompt_hash": prompt_hash,
                    "state_before": state_before,
                    "state_after": self.current_state,
                    "ttft_ms": round(ttft_ms, 2),
                    "total_latency_ms": round(total_latency_ms, 2),
                    "status": "COMPLETED",
                }
                self.turn_metrics.append(metric)
                logger.info(
                    "Turn Metrics: session=%s turn=%d prompt_hash=%s ttft=%.1fms total=%.1fms status=%s",
                    self.session_id,
                    metric["turn"],
                    metric["prompt_hash"],
                    metric["ttft_ms"],
                    metric["total_latency_ms"],
                    metric["status"],
                )

                await self.emit(
                    VoiceEvent(
                        type=VoiceEventType.AI_RESPONSE_COMPLETED,
                        data={"text": complete_text, "response_status": "COMPLETED"},
                        response_id=response_id,
                    )
                )
            else:
                # Interrupted turn handling
                spoken_text = " ".join(spoken_segments).strip()
                if spoken_text:
                    await self.tracker.on_ai_transcript(spoken_text)
                    await self.tracker.flush_ai_transcript()

                metric = {
                    "turn": self.current_question_number,
                    "response_id": response_id,
                    "prompt_hash": prompt_hash,
                    "state_before": state_before,
                    "state_after": self.current_state,
                    "ttft_ms": round(ttft_ms, 2),
                    "total_latency_ms": round(total_latency_ms, 2),
                    "status": "INTERRUPTED",
                }
                self.turn_metrics.append(metric)
                logger.info(
                    "Turn Metrics (Interrupted): session=%s turn=%d prompt_hash=%s ttft=%.1fms total=%.1fms status=%s",
                    self.session_id,
                    metric["turn"],
                    metric["prompt_hash"],
                    metric["ttft_ms"],
                    metric["total_latency_ms"],
                    metric["status"],
                )

                await self.emit(
                    VoiceEvent(
                        type=VoiceEventType.AI_RESPONSE_INTERRUPTED,
                        data={
                            "spoken_text": spoken_text,
                            "response_status": "INTERRUPTED",
                        },
                        response_id=response_id,
                    )
                )

        except asyncio.CancelledError:
            t_end = time.monotonic()
            ttft_ms = (t_first_token - t_start) * 1000 if t_first_token else 0.0
            total_latency_ms = (t_end - t_start) * 1000
            metric = {
                "turn": self.current_question_number,
                "response_id": response_id,
                "prompt_hash": prompt_hash,
                "state_before": state_before,
                "state_after": self.current_state,
                "ttft_ms": round(ttft_ms, 2),
                "total_latency_ms": round(total_latency_ms, 2),
                "status": "INTERRUPTED",
            }
            self.turn_metrics.append(metric)
            logger.debug("Response pipeline task cancelled for response %s", response_id)
            spoken_text = " ".join(spoken_segments).strip()
            await self.emit(
                VoiceEvent(
                    type=VoiceEventType.AI_RESPONSE_INTERRUPTED,
                    data={"spoken_text": spoken_text, "response_status": "INTERRUPTED"},
                    response_id=response_id,
                )
            )
        except Exception as exc:
            logger.error("Error in AI response pipeline: %s", exc, exc_info=True)
            await self.emit(
                VoiceEvent(
                    type=VoiceEventType.ERROR,
                    data={"code": 500, "detail": f"AI generation error: {exc}"},
                    response_id=response_id,
                )
            )

    async def handle_interrupt(self, reason: str = "CANDIDATE_SPEECH_STARTED") -> None:
        """3-Level Barge-In cancellation: Stops TTS tasks, cancels LLM task, flushes buffers."""
        if self.is_interrupted or not self._current_response_id:
            return

        logger.info(
            "Barge-in interrupt triggered: reason=%s response=%s",
            reason,
            self._current_response_id,
        )
        self.is_interrupted = True
        resp_id = self._current_response_id

        # Cancel all in-flight parallel TTS tasks immediately
        try:
            await self.tts.cancel()
        except Exception as tts_err:
            logger.warning("TTS cancel warning: %s", tts_err)

        if self._current_generation_task is not None and not self._current_generation_task.done():
            self._current_generation_task.cancel()
            try:
                await self._current_generation_task
            except (asyncio.CancelledError, Exception):
                pass
            self._current_generation_task = None

        await self.emit(
            VoiceEvent(
                type=VoiceEventType.AI_RESPONSE_INTERRUPTED,
                data={
                    "reason": reason,
                    "response_status": "INTERRUPTED",
                },
                response_id=resp_id,
            )
        )

    async def complete_interview(self) -> dict[str, Any] | None:
        """Finalize and evaluate complete interview session."""
        self.is_completed = True
        self.current_state = InterviewStage.COMPLETED
        await self.tracker.finalize_current_turn()
        evaluator = InterviewEvaluator()
        report = await evaluator.evaluate_session(self.session_id)
        await self.emit(
            VoiceEvent(
                type=VoiceEventType.SESSION_COMPLETED,
                data={
                    "session_id": str(self.session_id),
                    "overall_score": report.get("overall_score") if report else None,
                    "verdict": report.get("overall_verdict") or report.get("verdict") if report else None,
                    "report": report,
                },
            )
        )
        return report
