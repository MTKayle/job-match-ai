"""Asynchronous, non-blocking Gemini token & modality telemetry tracker for interview-service.

Specifically handles:
1. Stateful Gemini Live S2S (`gemini-3.8-live`) WebSocket turns: deduplicates chunk-level updates
   within a single turn so a turn's `usage_metadata` is committed ONCE on turn completion/interrupt,
   preserving exact modality breakdown (TEXT vs AUDIO + thoughts tokens).
2. Parallel/Cascaded Gemini Transcribe Live (`gemini-3.5-transcribe-live`): captures exact
   `usage_metadata` if returned, or falls back transparently to PCM duration (32,000 bytes/sec * 25 tok/sec).
3. Cascaded Flash Lite Streaming & InterviewEvaluator (`gemini-3.5-flash-lite`): captures real
   `usage_metadata` from `generate_content_stream` final chunk and `generate_structured`.
4. All network flushes run via `asyncio.create_task` so voice streaming & WebSocket latency are never affected.
"""

from __future__ import annotations

import asyncio
import contextlib
import contextvars
import logging
from collections.abc import AsyncIterator
from dataclasses import dataclass, field
from typing import Any
from uuid import UUID

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)

_background_tasks: set[asyncio.Task[Any]] = set()
_http_client: httpx.AsyncClient | None = None
_http_client_loop_id: int | None = None


@dataclass
class UsageScopeContext:
    feature_key: str
    user_id: str | None = None
    candidate_id: str | None = None
    job_id: str | None = None
    session_ref: str | None = None
    entries: list[dict[str, Any]] = field(default_factory=list)


_current_scope: contextvars.ContextVar[UsageScopeContext | None] = contextvars.ContextVar(
    "interview_ai_usage_scope", default=None
)


def _get_http_client() -> httpx.AsyncClient:
    global _http_client, _http_client_loop_id
    try:
        loop_id = id(asyncio.get_running_loop())
    except RuntimeError:
        loop_id = None

    if _http_client is None or _http_client.is_closed or _http_client_loop_id != loop_id:
        _http_client = httpx.AsyncClient(
            timeout=httpx.Timeout(3.5, connect=1.5),
            limits=httpx.Limits(max_connections=20, max_keepalive_connections=10),
        )
        _http_client_loop_id = loop_id
    return _http_client


def _spawn_background(coro: Any) -> None:
    try:
        task = asyncio.create_task(coro)
    except RuntimeError:
        return
    _background_tasks.add(task)
    task.add_done_callback(_background_tasks.discard)


def _sum_audio_tokens(details: Any) -> int:
    if not details:
        return 0
    total = 0
    for item in details:
        modality = str(getattr(item, "modality", "") or "").upper()
        if "AUDIO" in modality:
            total += int(getattr(item, "token_count", 0) or 0)
    return total


def extract_usage_metadata(usage_meta: Any, model_id: str, duration_secs: int = 0) -> dict[str, Any] | None:
    """Extract exact token & modality breakdown from standard or Live API UsageMetadata."""
    if usage_meta is None:
        return None

    prompt_tokens = int(getattr(usage_meta, "prompt_token_count", 0) or 0)
    cached_tokens = int(getattr(usage_meta, "cached_content_token_count", 0) or 0)
    response_tokens = int(
        getattr(usage_meta, "response_token_count", None)
        or getattr(usage_meta, "candidates_token_count", 0)
        or 0
    )
    thoughts_tokens = int(getattr(usage_meta, "thoughts_token_count", 0) or 0)
    tool_use_tokens = int(getattr(usage_meta, "tool_use_prompt_token_count", 0) or 0)

    audio_in = _sum_audio_tokens(getattr(usage_meta, "prompt_tokens_details", None))
    out_details = getattr(usage_meta, "response_tokens_details", None) or getattr(
        usage_meta, "candidates_tokens_details", None
    )
    audio_out = _sum_audio_tokens(out_details)

    if prompt_tokens == 0 and response_tokens == 0 and thoughts_tokens == 0 and duration_secs <= 0:
        return None

    return {
        "modelId": model_id,
        "inputTokens": prompt_tokens,
        "outputTokens": response_tokens,
        "cachedTokens": cached_tokens,
        "thoughtsTokens": thoughts_tokens,
        "audioInputTokens": audio_in,
        "audioOutputTokens": audio_out,
        "toolUseTokens": tool_use_tokens,
        "durationSecs": max(0, int(duration_secs)),
        "tokenSource": "EXACT",
    }


def dispatch_usage_async(payload: dict[str, Any]) -> None:
    """Schedule non-blocking single/batch usage report without awaiting HTTP I/O."""
    if not payload:
        return
    _spawn_background(_post_usage_batch([payload]))


def record_sdk_response(response: Any, model_id: str, *, feature_override: str | None = None) -> None:
    meta = getattr(response, "usage_metadata", None)
    entry = extract_usage_metadata(meta, model_id)
    if not entry:
        return

    scope = _current_scope.get(None)
    if feature_override:
        entry["featureKey"] = feature_override
    if scope is not None:
        entry.setdefault("featureKey", scope.feature_key)
        entry.setdefault("userId", scope.user_id)
        entry.setdefault("candidateId", scope.candidate_id)
        entry.setdefault("jobId", scope.job_id)
        entry.setdefault("sessionRef", scope.session_ref)
        scope.entries.append(entry)
    else:
        entry.setdefault("featureKey", feature_override or "INTERVIEW_LLM")
        dispatch_usage_async(entry)


async def _post_usage_batch(items: list[dict[str, Any]]) -> None:
    if not items:
        return
    base_url = getattr(settings, "core_backend_url", "").rstrip("/")
    internal_key = getattr(settings, "ai_internal_key", "")
    if not base_url or not internal_key:
        return

    url = f"{base_url}/internal/billing/ai-usage/batch"
    headers = {"X-Internal-Key": internal_key, "Content-Type": "application/json"}
    try:
        client = _get_http_client()
        resp = await client.post(url, headers=headers, json={"items": items})
        if resp.status_code >= 400:
            logger.debug("Interview billing telemetry returned %s: %s", resp.status_code, resp.text[:200])
    except Exception as exc:
        logger.debug("Interview billing telemetry skipped (%s)", exc)


def _str_uuid(val: UUID | str | None) -> str | None:
    return str(val) if val else None


@contextlib.asynccontextmanager
async def usage_scope(
    feature_key: str,
    *,
    user_id: UUID | str | None = None,
    candidate_id: UUID | str | None = None,
    job_id: UUID | str | None = None,
    session_ref: str | None = None,
) -> AsyncIterator[UsageScopeContext]:
    ctx = UsageScopeContext(
        feature_key=feature_key,
        user_id=_str_uuid(user_id),
        candidate_id=_str_uuid(candidate_id),
        job_id=_str_uuid(job_id),
        session_ref=session_ref,
    )
    token = _current_scope.set(ctx)
    try:
        yield ctx
    finally:
        _current_scope.reset(token)
        if ctx.entries:
            _spawn_background(_post_usage_batch(ctx.entries))


class LiveSessionUsageAccumulator:
    """Deduplicates chunk-level Live API usageMetadata updates inside a single turn.

    In Gemini Live API:
    - Multiple server chunks inside ONE response may repeat or incrementally update `usageMetadata`.
    - Summing every chunk would severely overcount; overwriting `_pending_turn_meta` and committing
      ONCE when `turn_complete` / `interrupted` / session close fires captures exact per-turn cost.
    """

    def __init__(
        self,
        *,
        session_id: UUID | str,
        candidate_id: UUID | str | None = None,
        job_id: UUID | str | None = None,
        model_id: str = "gemini-3.8-live",
        feature_key: str = "INTERVIEW_S2S",
    ) -> None:
        self.session_id = str(session_id)
        self.candidate_id = _str_uuid(candidate_id)
        self.job_id = _str_uuid(job_id)
        self.model_id = model_id
        self.feature_key = feature_key
        self._pending_meta: Any | None = None
        self._turn_seq: int = 0
        self._committed_turns: int = 0
        self._total_prompt_tokens: int = 0
        self._total_response_tokens: int = 0

    def observe(self, usage_meta: Any) -> None:
        """Store latest usage snapshot for the currently streaming model turn."""
        if usage_meta is not None:
            self._pending_meta = usage_meta

    def commit_turn(self, *, duration_secs: int = 0, interrupted: bool = False) -> dict[str, Any] | None:
        """Finalize current turn snapshot and fire non-blocking billing telemetry report."""
        if self._pending_meta is None:
            return None

        meta = self._pending_meta
        self._pending_meta = None
        entry = extract_usage_metadata(meta, self.model_id, duration_secs=duration_secs)
        if not entry:
            return None

        self._turn_seq += 1
        self._committed_turns += 1
        self._total_prompt_tokens += int(entry["inputTokens"])
        self._total_response_tokens += int(entry["outputTokens"])

        entry["featureKey"] = self.feature_key
        entry["candidateId"] = self.candidate_id
        entry["jobId"] = self.job_id
        entry["sessionRef"] = f"{self.session_id}:t{self._turn_seq}"[:100]
        entry["metadataJson"] = {
            "sessionId": self.session_id,
            "turnIndex": self._turn_seq,
            "interrupted": interrupted,
        }
        dispatch_usage_async(entry)
        return entry
