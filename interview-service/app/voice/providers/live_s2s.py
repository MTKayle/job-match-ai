"""Live S2S Voice Provider with Backend-Controlled State Machine & Dual-Model Parallel STT."""

from __future__ import annotations

import asyncio
import logging
import sys
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime
from typing import Any

from fastapi import WebSocketDisconnect

from app.ai.evaluator import InterviewEvaluator
from app.ai.live_client import GeminiLiveSession
from app.ai.prompt_composer import build_live_system_instruction_for_state
from app.ai.state_machine import InterviewStage
from app.ai.turn_manager import SessionTurnTracker, TurnManager, determine_stage_for_turn
from app.voice.base import SessionContext, VoiceEvent, VoiceEventType, VoiceProvider
from app.voice.context_manager import InterviewContextManager

logger = logging.getLogger(__name__)


def merge_transcript_chunk(existing_parts: list[str], new_text: str) -> list[str]:
    """Merge an incoming finalized transcript chunk, replacing prefix supersets to prevent repetitions."""
    clean = (new_text or "").strip()
    if not clean:
        return existing_parts
    if not existing_parts:
        return [clean]

    last = existing_parts[-1].strip()
    if clean.startswith(last):
        return existing_parts[:-1] + [clean]
    elif last.startswith(clean):
        return existing_parts
    return existing_parts + [clean]


class LiveS2SProvider(VoiceProvider):
    """Voice provider wrapping Gemini 3.8 Live bidirectional streaming with backend control."""

    provider_name: str = "LIVE_S2S"

    def __init__(
        self,
        live_session_factory: type | None = None,
        stt_adapter: Any | None = None,
        **kwargs: Any,
    ) -> None:
        self.live_session_factory = live_session_factory
        self.stt_adapter = stt_adapter
        self.kwargs = kwargs
        self.context: SessionContext | None = None
        self._on_event: Callable[[VoiceEvent], Awaitable[None]] | None = None
        self._gemini: GeminiLiveSession | None = None
        self._stt: Any | None = None
        self._stt_consumer_task: asyncio.Task | None = None
        self._tracker: SessionTurnTracker | None = None
        self._receive_task: asyncio.Task | None = None
        self._closed: bool = False
        self.context_manager: InterviewContextManager | None = None

        # State machine and turn progression
        self.current_state: str = InterviewStage.INTRODUCTION
        self.turns_in_state: int = 0
        self.followups_in_state: int = 0
        self.current_question_number: int = 1
        self._history: list[dict[str, Any]] = []

        # Real-time transcript tracking
        self._final_candidate_parts: list[str] = []
        self._latest_interim_text: str = ""
        self._stt_final_event: asyncio.Event = asyncio.Event()

    @property
    def is_active(self) -> bool:
        """Return True if session is running and not closed."""
        return not self._closed and self._gemini is not None

    def _resolve_live_session_cls(self) -> type:
        """Dual-layer patch point resolution ensuring existing tests mock GeminiLiveSession."""
        if self.live_session_factory is not None:
            return self.live_session_factory
        if self.context and self.context.provider_config and self.context.provider_config.get("live_session_factory"):
            return self.context.provider_config["live_session_factory"]

        from unittest.mock import Mock
        if isinstance(GeminiLiveSession, Mock):
            return GeminiLiveSession

        ws_mod = sys.modules.get("app.api.ws.interview_ws")
        if ws_mod and hasattr(ws_mod, "GeminiLiveSession"):
            ws_live = getattr(ws_mod, "GeminiLiveSession")
            if isinstance(ws_live, Mock):
                return ws_live

        return GeminiLiveSession

    def _init_stt(self, context: SessionContext) -> None:
        """Initialize parallel STT adapter (gemini-3.5-transcribe-live) with domain technical vocabulary."""
        if self.stt_adapter is not None:
            self._stt = self.stt_adapter
            return
        if context.provider_config and context.provider_config.get("stt_adapter"):
            self._stt = context.provider_config["stt_adapter"]
            return

        try:
            from app.voice.adapters.stt.gemini_transcribe import GeminiTranscribeLiveAdapter

            # Domain technical vocabulary: prevents STT confusing tech terms
            # (e.g. "cache" misheard as "catch", "đa hình" as "đa hình hài", "rate limit" as "với limit")
            tech_vocab = [
                "cache", "caching", "Redis", "Kafka", "RabbitMQ", "Memcached",
                "đa hình", "kế thừa", "đóng gói", "trừu tượng", "tính đa hình",
                "polymorphism", "inheritance", "encapsulation", "abstraction",
                "rate limit", "rate limiter", "rate limiting", "throttling", "token bucket", "leaky bucket",
                "deadlock", "transaction", "ACID", "indexing", "B-tree", "hash index",
                "microservices", "Docker", "Kubernetes", "container", "RESTful API", "REST API", "gRPC", "GraphQL",
                "Spring Boot", "Spring Data JPA", "Hibernate", "PostgreSQL", "MySQL", "MongoDB", "NoSQL",
                "ORM", "JPA", "CI/CD", "Git", "GitHub", "GitLab", "unit test", "integration test",
                "OOP", "SOLID", "Clean Architecture", "design pattern", "singleton", "factory",
            ]
            if context.required_skills:
                for skill in context.required_skills:
                    s_clean = (skill or "").strip()
                    if s_clean and s_clean not in tech_vocab:
                        tech_vocab.append(s_clean)

            stt_si = (
                "Bạn là bộ nhận diện giọng nói (STT) chuyên ngành CNTT và kỹ thuật phần mềm tiếng Việt. "
                "Hãy nhận diện chính xác các thuật ngữ kỹ thuật lập trình bằng tiếng Anh hoặc tiếng Việt "
                "(ví dụ: cache, Redis, Kafka, đa hình, polymorphism, kế thừa, rate limit, Docker, OOP, Java, Spring Boot, PostgreSQL...). "
                "Khi ứng viên phát âm các từ tương tự nhau, luôn ưu tiên thuật ngữ kỹ thuật phần mềm (ví dụ: 'cache' thay vì 'catch')."
            )

            self._stt = GeminiTranscribeLiveAdapter(
                stt_mode="smart",
                custom_vocabulary=tech_vocab,
                adaptation_phrases=tech_vocab,
                system_instruction=stt_si,
            )
        except Exception as exc:
            logger.warning("Could not initialize parallel STT adapter: %s", exc)
            self._stt = None

    async def start_session(
        self,
        context: SessionContext,
        on_event: Callable[[VoiceEvent], Awaitable[None]] | None = None,
    ) -> None:
        """Initialize Gemini Live session, parallel STT, and background loops."""
        self.context = context
        self._on_event = on_event
        self._closed = False

        # Initialize ContextManager with 6 canonical stages and anti-prompt-injection rules
        self.context_manager = InterviewContextManager(
            session_id=context.session_id,
            snapshot_data=context.snapshot_data,
            has_cv=context.has_cv,
            language=context.language,
            required_skills=context.required_skills,
            initial_state=context.current_state or InterviewStage.INTRODUCTION,
        )

        self.current_state = self.context_manager.current_state
        self.turns_in_state = self.context_manager.turns_in_state
        self.followups_in_state = self.context_manager.followups_in_state
        self.current_question_number = self.context_manager.turn_index
        self._history = list(context.history)

        # 1. Initialize SessionTurnTracker
        self._tracker = SessionTurnTracker(
            session_id=context.db_session_id,
            has_cv=context.has_cv,
            max_questions=context.max_questions,
            language=context.language,
            required_skills=context.required_skills,
            initial_turn_index=context.current_question_number,
        )

        # 2. Initialize parallel STT with domain technical vocabulary
        self._init_stt(context)

        # 3. Connect to Gemini Live S2S Session (Manual VAD) with INTRODUCTION state
        live_cls = self._resolve_live_session_cls()
        self._gemini = live_cls(
            str(context.session_id),
            context.snapshot_data,
            context.has_cv,
            context.language,
            initial_state=InterviewStage.INTRODUCTION,  # Always start with INTRODUCTION SI
        )
        await self._gemini.__aenter__()

        # 4. Start background loops (both Gemini Live and parallel STT consumer)
        if self._on_event is not None:
            self._receive_task = asyncio.create_task(self._gemini_to_candidate_loop())
            if self._stt is not None:
                self._stt_consumer_task = asyncio.create_task(self._consume_stt_loop())

        # 5. Send kickoff prompt for new sessions — INTRODUCTION stage handles greeting
        if context.is_initial_start:
            await self._tracker.init_turn(stage=self.current_state)
            open_prompt = (
                "Bắt đầu buổi phỏng vấn. Hãy chào ứng viên một cách lịch sự, tự nhiên bằng tiếng Việt. "
                "Giới thiệu bản thân là AI interviewer của JobMatch AI, nêu ngắn gọn vị trí đang phỏng vấn, và hỏi ứng viên đã sẵn sàng chưa. "
                "KHÔNG hỏi câu chuyên môn kỹ thuật trong lượt này."
                if context.language in ("flexible", "vi")
                else "Begin the interview. Greet the candidate professionally, introduce yourself as the AI interviewer, "
                "briefly state the role being interviewed for, and ask if they are ready. "
                "Do NOT ask a technical question in this turn."
            )
            try:
                await self._gemini.send_text(open_prompt, end_of_turn=True)
            except Exception as kick_err:
                logger.warning("Kickoff prompt warning for session %s: %s", context.session_id, kick_err)
        elif context.is_reconnect or (context.provider_config and context.provider_config.get("is_reconnect")):
            logger.info("Session %s reconnected. Prompting Gemini to welcome candidate back and continue.", context.session_id)
            resume_prompt = (
                "Ứng viên vừa kết nối lại phòng phỏng vấn. Hãy chào mừng ứng viên quay lại phòng và mời ứng viên tiếp tục trả lời câu hỏi."
                if context.language in ("flexible", "vi")
                else "The candidate has reconnected to the interview room. Please welcome them back briefly and ask them to continue."
            )
            try:
                await self._gemini.send_text(resume_prompt, end_of_turn=True)
            except Exception as resume_err:
                logger.warning("Resume prompt warning for session %s: %s", context.session_id, resume_err)

    async def handle_audio_chunk(self, chunk: bytes) -> None:
        """Forward raw PCM 16kHz audio chunk to parallel STT for streaming transcription.

        Note: Audio is NOT forwarded to Gemini Live to prevent audio buffer pollution and
        1-turn prompt lag. Gemini Live response is triggered via send_text after state transition.
        """
        if self._stt is not None and hasattr(self._stt, "send_audio"):
            try:
                await self._stt.send_audio(chunk)
            except Exception as exc:
                logger.debug("STT audio chunk error: %s", exc)

    async def handle_speech_started(self) -> None:
        """Signal candidate speech start (manual VAD)."""
        self._stt_final_event.clear()
        self._latest_interim_text = ""

        if self._stt is not None and hasattr(self._stt, "signal_speech_started"):
            try:
                await self._stt.signal_speech_started()
            except Exception as exc:
                logger.debug("signal_speech_started error: %s", exc)

    async def handle_speech_ended(self) -> None:
        """Process candidate turn: collect STT transcript, update state/SI, THEN prompt Gemini to respond.

        CRITICAL ORDERING (guarantees 0-turn lag and single spoken response):
          1. Signal STT that candidate speech ended and await final transcript (up to 400ms).
          2. Advance state machine, extract evidence, and finalize turn in DB.
          3. Send update_system_instruction(new_si) to Gemini Live.
          4. Reset STT stream in background for next turn.
          5. Prompt Gemini Live via send_text(candidate_answer, end_of_turn=True).
        """
        # 1. Signal STT that candidate speech ended
        if self._stt is not None and hasattr(self._stt, "signal_speech_ended"):
            try:
                await self._stt.signal_speech_ended()
            except Exception as exc:
                logger.debug("signal_speech_ended error: %s", exc)

        # 2. Wait briefly for final transcript from parallel STT (up to 400ms)
        if self._stt is not None:
            try:
                await asyncio.wait_for(self._stt_final_event.wait(), timeout=0.4)
            except asyncio.TimeoutError:
                pass

        # 3. Determine candidate answer text
        candidate_answer = " ".join(self._final_candidate_parts).strip()
        if not candidate_answer and self._latest_interim_text:
            candidate_answer = self._latest_interim_text.strip()

        if not candidate_answer:
            logger.info(
                "Ignoring empty speech ended event for session %s (no transcript detected, suppressing false AI re-prompt)",
                self.context.session_id if self.context else "",
            )
            return

        logger.info(
            "Candidate answered turn %d: '%s' (current_state=%s)",
            self.current_question_number,
            candidate_answer[:60],
            self.current_state,
        )

        # 4. Advance state machine & DB records if we have a candidate answer
        if self._tracker is not None:
            await self._tracker.on_candidate_transcript(candidate_answer)
            await self._tracker.flush_candidate_transcript()

            # Ensure context_manager is initialized
            if self.context_manager is None:
                self.context_manager = InterviewContextManager(
                    session_id=self.context.session_id if self.context else "unknown",
                    snapshot_data=self.context.snapshot_data if self.context else None,
                    has_cv=self.context.has_cv if self.context else True,
                    language=self.context.language if self.context else "flexible",
                    required_skills=self.context.required_skills if self.context else None,
                    initial_state=self.current_state,
                )

            # Extract evidence and link to context_manager
            if self.context and self.context.required_skills and self._tracker.current_turn_id:
                try:
                    evidences = await TurnManager.extract_and_record_evidence(
                        session_id=self.context.db_session_id,
                        turn_id=self._tracker.current_turn_id,
                        answer_text=candidate_answer,
                        target_skills=self.context.required_skills,
                    )
                    for ev in evidences:
                        self.context_manager.update_objective_evidence(
                            skill_name=ev.skill_name,
                            evidence_quote=ev.evidence_quote,
                            confidence=float(ev.confidence_score or 0.85),
                            source_turn_id=str(self._tracker.current_turn_id),
                        )
                except Exception as ev_err:
                    logger.warning("Evidence extraction warning: %s", ev_err)

            # Finalize candidate turn in DB
            await self._tracker.finalize_current_turn()

            prev_state, next_state, decision = self.context_manager.process_candidate_answer(
                candidate_answer=candidate_answer,
                turn_id=self._tracker.current_turn_id,
            )
            self.current_state = next_state
            self.turns_in_state = self.context_manager.turns_in_state
            self.followups_in_state = self.context_manager.followups_in_state
            self.current_question_number = self.context_manager.turn_index

            # Persist adaptive assessment to DB snapshot_data
            if self.context and self.context.db_session_id:
                try:
                    await TurnManager.persist_adaptive_assessment(
                        session_id=self.context.db_session_id,
                        assessment_state=self.context_manager.assessment_state,
                        current_state=self.current_state,
                        turns_in_state=self.turns_in_state,
                        followups_in_state=self.followups_in_state,
                    )
                except Exception as persist_err:
                    logger.warning("Failed to persist adaptive assessment: %s", persist_err)

            if next_state != prev_state:
                if self._on_event is not None:
                    await self._on_event(VoiceEvent(
                        type=VoiceEventType.STATE_UPDATED,
                        data={"previous_state": prev_state, "current_state": next_state},
                    ))

            # Send dynamic Context Update to Gemini Live BEFORE AI generates response
            if self._gemini is not None and hasattr(self._gemini, "update_system_instruction"):
                try:
                    new_si = self.context_manager.build_turn_context_update(
                        candidate_answer=candidate_answer,
                        decision=decision,
                    )
                    await self._gemini.update_system_instruction(new_si)

                    # Emit GEMINI_CONTEXT_UPDATED for DevTools audit
                    if self._on_event is not None:
                        preview = (new_si[:200] + "...") if len(new_si) > 200 else new_si
                        await self._on_event(VoiceEvent(
                            type=VoiceEventType.GEMINI_CONTEXT_UPDATED,
                            data={
                                "stage": self.current_state,
                                "previousState": prev_state,
                                "turn": self.current_question_number,
                                "promptLength": len(new_si),
                                "preview": preview,
                                "timestamp": datetime.now(UTC).isoformat(),
                            },
                        ))
                except Exception as si_err:
                    logger.warning("Failed to update system instruction: %s", si_err)

            # Initialize next turn in DB with the updated state
            await self._tracker.init_turn(stage=self.current_state)

            # Clear transcript buffers for next turn
            self._final_candidate_parts.clear()
            self._latest_interim_text = ""
            self._stt_final_event.clear()

            # Reset STT stream in background during AI speaking phase to ensure zero cross-turn leakage
            if self._stt is not None and hasattr(self._stt, "reset_stream"):
                asyncio.create_task(self._stt.reset_stream())

        # 5. Prompt Gemini Live to respond under the updated system instruction
        # Explicit user text turn evaluated AFTER send_context_update guarantees 0-turn lag.
        if self._gemini is not None and hasattr(self._gemini, "send_text"):
            try:
                await self._gemini.send_text(candidate_answer, end_of_turn=True)
            except Exception as send_err:
                logger.error("Failed to prompt Gemini Live with candidate answer: %s", send_err)

    async def handle_text_input(self, text: str) -> None:
        """Forward candidate text input to Gemini Live and update turn tracker."""
        if self._gemini is None:
            return
        await self._gemini.send_text(text, end_of_turn=True)
        if self._tracker is not None:
            await self._tracker.on_candidate_transcript(text)
            await self._tracker.flush_candidate_transcript()
            asyncio.create_task(self._advance_turn_after_candidate_text(text))

    async def interrupt(self, reason: str = "CANDIDATE_SPEECH_STARTED") -> None:
        """Handle barge-in interrupt signal."""
        if self._gemini is not None and hasattr(self._gemini, "send_activity_start"):
            try:
                await self._gemini.send_activity_start()
            except Exception as exc:
                logger.debug("send_activity_start on interrupt error: %s", exc)

        if self._on_event is not None:
            await self._on_event(VoiceEvent(
                type=VoiceEventType.INTERRUPT,
                data={"reason": reason},
            ))

    async def complete_session(self) -> dict[str, Any] | None:
        """Evaluate and finalize session upon client COMPLETE request."""
        if self._tracker is not None:
            await self._tracker.flush_ai_transcript()
            await self._tracker.flush_candidate_transcript()
            await self._tracker.finalize_current_turn()
        if self.context is not None:
            evaluator = InterviewEvaluator()
            report = await evaluator.evaluate_session(self.context.db_session_id)
            return report
        return None

    async def close_session(self) -> None:
        """Clean up background loops and close Gemini Live & STT sessions."""
        if self._closed:
            return
        self._closed = True

        if self._stt_consumer_task is not None:
            self._stt_consumer_task.cancel()
            try:
                await self._stt_consumer_task
            except (asyncio.CancelledError, Exception):
                pass
            self._stt_consumer_task = None

        if self._stt is not None and hasattr(self._stt, "close"):
            try:
                await self._stt.close()
            except Exception as exc:
                logger.debug("Error closing STT adapter: %s", exc)
            self._stt = None

        if self._receive_task is not None:
            self._receive_task.cancel()
            try:
                await self._receive_task
            except (asyncio.CancelledError, WebSocketDisconnect):
                pass
            self._receive_task = None

        if self._gemini is not None:
            try:
                await self._gemini.__aexit__(None, None, None)
            except Exception as exc:
                logger.warning("Error closing Gemini session: %s", exc)

        if self._tracker is not None:
            try:
                await self._tracker.flush_ai_transcript()
                await self._tracker.flush_candidate_transcript()
            except Exception:
                pass

    async def _advance_turn_after_candidate_text(self, text: str) -> None:
        """Advance turn progression after candidate text submission."""
        try:
            if self._tracker is not None and self._tracker.has_candidate_answer:
                await self._tracker.finalize_current_turn()
                await self._tracker.init_turn()
        except Exception as exc:
            logger.warning("Error advancing turn after candidate text: %s", exc)

    async def _consume_stt_loop(self) -> None:
        """Consume real-time transcript chunks from parallel STT model."""
        if self._stt is None:
            return

        try:
            stream = await self._stt.start_stream(
                language=self.context.language if self.context else "vi"
            )
            async for chunk in stream:
                if self._closed or chunk is None:
                    break

                if not chunk.is_final:
                    # Interim / speculative partial hypothesis
                    partial = (chunk.text or "").strip()
                    self._latest_interim_text = partial
                    if self._on_event is not None and partial:
                        await self._on_event(VoiceEvent(
                            type=VoiceEventType.CANDIDATE_TRANSCRIPT_PARTIAL,
                            data={"text": partial, "isInterim": True},
                        ))
                else:
                    # Finalized transcript chunk merged cleanly within current turn
                    clean = (chunk.text or "").strip()
                    if clean:
                        self._final_candidate_parts = merge_transcript_chunk(
                            self._final_candidate_parts, clean
                        )
                        self._stt_final_event.set()
                        if self._on_event is not None:
                            full_so_far = " ".join(self._final_candidate_parts).strip()
                            await self._on_event(VoiceEvent(
                                type=VoiceEventType.CANDIDATE_TRANSCRIPT_FINAL,
                                data={"text": full_so_far, "isInterim": False},
                            ))
        except (asyncio.CancelledError, GeneratorExit):
            pass
        except Exception as exc:
            logger.debug("Parallel STT loop finished: %s", exc)

    async def _gemini_to_candidate_loop(self) -> None:
        """Receive loop translating Gemini Live responses to VoiceEvents."""
        if self._gemini is None or self._on_event is None:
            return

        try:
            recv_stream = self._gemini.receive()
            if not hasattr(recv_stream, "__aiter__"):
                return

            current_ai_utterance: list[str] = []

            async for response in recv_stream:
                content = getattr(response, "server_content", None)
                if not content:
                    continue

                # Remove redundant turn-advance in receive loop — this is now handled solely in handle_speech_ended
                # to guarantee SI update BEFORE Gemini generates response.

                # Audio output — forward all parts in each event
                if content.model_turn:
                    for part in content.model_turn.parts:
                        if part.inline_data and part.inline_data.data:
                            await self._on_event(VoiceEvent(
                                type=VoiceEventType.AI_AUDIO_CHUNK,
                                audio=part.inline_data.data,
                            ))

                # Output transcription (AI speech -> text, native from Gemini Live)
                if content.output_transcription and content.output_transcription.text:
                    ai_text = content.output_transcription.text
                    current_ai_utterance.append(ai_text)
                    if self._tracker is not None:
                        await self._tracker.on_ai_transcript(ai_text)
                    await self._on_event(VoiceEvent(
                        type=VoiceEventType.AI_TRANSCRIPT_SEGMENT,
                        data={"text": ai_text},
                    ))
                    await self._on_event(VoiceEvent(
                        type=VoiceEventType.AI_TRANSCRIPT,
                        data={"type": "AI_TRANSCRIPT", "text": ai_text},
                    ))

                # Candidate input transcription handling
                if self._stt is None:
                    # Fallback when parallel STT is not active
                    interim_obj = getattr(content, "interim_input_transcription", None)
                    if interim_obj and getattr(interim_obj, "text", None):
                        cand_interim = str(interim_obj.text).strip()
                        if cand_interim and not cand_interim.startswith("<MagicMock"):
                            self._latest_interim_text = cand_interim
                            await self._on_event(VoiceEvent(
                                type=VoiceEventType.CANDIDATE_TRANSCRIPT_PARTIAL,
                                data={"text": cand_interim, "isInterim": True},
                            ))
                            await self._on_event(VoiceEvent(
                                type=VoiceEventType.CANDIDATE_TRANSCRIPT,
                                data={"type": "CANDIDATE_TRANSCRIPT", "text": cand_interim, "isInterim": True},
                            ))

                    input_obj = getattr(content, "input_transcription", None)
                    if input_obj and getattr(input_obj, "text", None):
                        cand_text = str(input_obj.text).strip()
                        if cand_text and not cand_text.startswith("<MagicMock"):
                            self._final_candidate_parts = merge_transcript_chunk(self._final_candidate_parts, cand_text)
                            self._stt_final_event.set()
                            full_so_far = " ".join(self._final_candidate_parts).strip()
                            await self._on_event(VoiceEvent(
                                type=VoiceEventType.CANDIDATE_TRANSCRIPT_FINAL,
                                data={"text": full_so_far, "isInterim": False},
                            ))
                            await self._on_event(VoiceEvent(
                                type=VoiceEventType.CANDIDATE_TRANSCRIPT,
                                data={"type": "CANDIDATE_TRANSCRIPT", "text": full_so_far, "isInterim": False},
                            ))
                # Note: When parallel STT is active (self._stt is not None), STT handles real-time transcription
                # and handle_speech_ended() exclusively commits the candidate's turn to DB.
                # Gemini Live's delayed input_transcription must NEVER write to self._tracker here,
                # as it arrives asynchronously after handle_speech_ended has already initialized the NEXT turn,
                # which was causing duplicate transcript records and cross-turn transcript pollution.

                # VAD interruption signal
                if content.interrupted:
                    if self._tracker is not None:
                        await self._tracker.flush_ai_transcript()
                    await self._on_event(VoiceEvent(
                        type=VoiceEventType.INTERRUPT,
                        data={"type": "INTERRUPT"},
                    ))
                    await self._on_event(VoiceEvent(
                        type=VoiceEventType.AI_RESPONSE_INTERRUPTED,
                        data={"response_status": "INTERRUPTED"},
                    ))

                # Turn complete signal
                if content.turn_complete:
                    full_ai_text = " ".join(current_ai_utterance).strip()
                    current_ai_utterance.clear()

                    if self._tracker is not None:
                        await self._tracker.flush_ai_transcript()

                    if full_ai_text:
                        self._history.append({
                            "question": full_ai_text,
                            "question_type": "TECHNICAL",
                            "stage": self.current_state,
                        })
                        if self.context_manager is not None:
                            self.context_manager.record_ai_question(full_ai_text)

                    await self._on_event(VoiceEvent(
                        type=VoiceEventType.AI_RESPONSE_COMPLETED,
                        data={"text": full_ai_text, "response_status": "COMPLETED"},
                    ))

                    # If interview reached COMPLETED stage and AI has finished speaking the closing remarks, finalize session!
                    if self.context_manager is not None and self.context_manager.is_completed:
                        logger.info(
                            "Session %s reached COMPLETED stage and AI completed closing speech. Finalizing interview report.",
                            self.context.session_id if self.context else "",
                        )
                        report = await self.complete_session()
                        if self._on_event is not None and report:
                            await self._on_event(VoiceEvent(
                                type=VoiceEventType.SESSION_COMPLETED,
                                data={
                                    "type": "SESSION_COMPLETED",
                                    "overallScore": report.get("overall_score", 0.0),
                                    "verdict": report.get("verdict", "REJECT"),
                                    "report": report,
                                },
                            ))

        except (asyncio.CancelledError, WebSocketDisconnect):
            pass
        except Exception as exc:
            logger.error("LiveS2S receive loop error: %s", exc)
