"""Asynchronous, non-blocking Gemini token & modality telemetry tracker for ai-service.

Captures real `response.usage_metadata` (input, output, cached, thoughts, audio modalities)
and `embed_content` statistics via `contextvars`, then flushes aggregated batches cleanly to
Java Core (`POST /internal/billing/ai-usage/batch`) using fire-and-forget `asyncio.create_task`.
"""

from __future__ import annotations

import asyncio
import contextlib
import contextvars
import json
import logging
from collections.abc import AsyncIterator
from dataclasses import dataclass, field
from typing import Any
from uuid import UUID, uuid4

import httpx

try:
    from aiokafka import AIOKafkaProducer
except ImportError:  # pragma: no cover
    AIOKafkaProducer = None  # type: ignore[assignment,misc]

try:
    from google import genai
except ImportError:  # pragma: no cover
    genai = None  # type: ignore[assignment]

from app.core.config import settings

logger = logging.getLogger(__name__)

_background_tasks: set[asyncio.Task[Any]] = set()
_http_client: httpx.AsyncClient | None = None
_http_client_loop_id: int | None = None
_kafka_producer: Any | None = None
_kafka_loop_id: int | None = None
_kafka_lock: asyncio.Lock | None = None
_kafka_lock_loop_id: int | None = None
_genai_client: Any | None = None
_genai_client_key: str | None = None
_genai_client_loop_id: int | None = None


@dataclass
class UsageScopeContext:
    feature_key: str
    user_id: str | None = None
    candidate_id: str | None = None
    job_id: str | None = None
    recruiter_id: str | None = None
    session_ref: str | None = None
    entries: list[dict[str, Any]] = field(default_factory=list)


_current_scope: contextvars.ContextVar[UsageScopeContext | None] = contextvars.ContextVar(
    "ai_usage_scope", default=None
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


def extract_generate_usage(response: Any, model_id: str) -> dict[str, Any] | None:
    """Extract exact token & modality breakdown from a GenerateContentResponse."""
    meta = getattr(response, "usage_metadata", None)
    if meta is None:
        return None

    prompt_tokens = int(getattr(meta, "prompt_token_count", 0) or 0)
    cached_tokens = int(getattr(meta, "cached_content_token_count", 0) or 0)
    candidates_tokens = int(
        getattr(meta, "candidates_token_count", None)
        or getattr(meta, "response_token_count", 0)
        or 0
    )
    thoughts_tokens = int(getattr(meta, "thoughts_token_count", 0) or 0)
    tool_use_tokens = int(getattr(meta, "tool_use_prompt_token_count", 0) or 0)

    audio_in = _sum_audio_tokens(getattr(meta, "prompt_tokens_details", None))
    out_details = getattr(meta, "candidates_tokens_details", None) or getattr(
        meta, "response_tokens_details", None
    )
    audio_out = _sum_audio_tokens(out_details)

    if prompt_tokens == 0 and candidates_tokens == 0 and thoughts_tokens == 0:
        return None

    return {
        "modelId": model_id,
        "inputTokens": prompt_tokens,
        "outputTokens": candidates_tokens,
        "cachedTokens": cached_tokens,
        "thoughtsTokens": thoughts_tokens,
        "audioInputTokens": audio_in,
        "audioOutputTokens": audio_out,
        "toolUseTokens": tool_use_tokens,
        "durationSecs": 0,
        "tokenSource": "EXACT",
    }


def extract_embedding_usage(result: Any, text: str, model_id: str) -> dict[str, Any]:
    """Extract token count from EmbedContentResponse.statistics if present, else queue background count_tokens with heuristic fallback."""
    clean = (text or "").strip()
    token_count = 0
    token_source = "ESTIMATED"
    embeddings = getattr(result, "embeddings", None)
    if embeddings and len(embeddings) > 0:
        stats = getattr(embeddings[0], "statistics", None)
        stat_tokens = int(getattr(stats, "token_count", 0) or 0) if stats is not None else 0
        if stat_tokens > 0:
            token_count = stat_tokens
            token_source = "EXACT"

    if token_count <= 0:
        if not clean:
            return {}
        token_count = max(1, len(clean) // 4)

    record: dict[str, Any] = {
        "modelId": model_id,
        "inputTokens": token_count,
        "outputTokens": 0,
        "cachedTokens": 0,
        "thoughtsTokens": 0,
        "audioInputTokens": 0,
        "audioOutputTokens": 0,
        "toolUseTokens": 0,
        "durationSecs": 0,
        "tokenSource": token_source,
    }
    if token_source != "EXACT" and clean:
        record["_rawText"] = clean
    return record


def record_in_current_scope(entry: dict[str, Any] | None, *, feature_override: str | None = None) -> None:
    """Append a Gemini call usage record into active scope (or dispatch standalone async if unscoped)."""
    if not entry:
        return
    scope = _current_scope.get(None)
    item = dict(entry)
    if feature_override:
        item["featureKey"] = feature_override
    if scope is not None:
        item.setdefault("featureKey", scope.feature_key)
        item.setdefault("userId", scope.user_id)
        item.setdefault("candidateId", scope.candidate_id)
        item.setdefault("jobId", scope.job_id)
        item.setdefault("recruiterId", scope.recruiter_id)
        item.setdefault("sessionRef", scope.session_ref)
        scope.entries.append(item)
    else:
        item.setdefault("featureKey", feature_override or "AI_BACKGROUND")
        _spawn_background(_post_batch([item]))


def _merge_batch_entries(entries: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Aggregate repeated calls sharing the same feature+model+tokenSource inside one scope (e.g., section embeddings)."""
    grouped: dict[tuple[Any, ...], dict[str, Any]] = {}
    for e in entries:
        key = (
            e.get("featureKey"),
            e.get("modelId"),
            e.get("tokenSource"),
            e.get("userId"),
            e.get("candidateId"),
            e.get("jobId"),
            e.get("recruiterId"),
            e.get("sessionRef"),
        )
        raw_texts: list[str] = []
        if e.get("_rawText"):
            raw_texts.append(str(e["_rawText"]))
        if isinstance(e.get("_rawTexts"), list):
            raw_texts.extend(str(t) for t in e["_rawTexts"] if t)

        existing = grouped.get(key)
        if existing is None:
            copy = {k: v for k, v in e.items() if k not in ("_rawText", "_rawTexts")}
            copy["metadataJson"] = {"callCount": 1}
            if raw_texts:
                copy["_rawTexts"] = raw_texts
            grouped[key] = copy
        else:
            for num_col in (
                "inputTokens",
                "outputTokens",
                "cachedTokens",
                "thoughtsTokens",
                "audioInputTokens",
                "audioOutputTokens",
                "toolUseTokens",
                "durationSecs",
            ):
                existing[num_col] = int(existing.get(num_col, 0)) + int(e.get(num_col, 0))
            if raw_texts:
                existing.setdefault("_rawTexts", []).extend(raw_texts)
            meta = existing.setdefault("metadataJson", {"callCount": 1})
            meta["callCount"] = int(meta.get("callCount", 1)) + 1
    return list(grouped.values())


def _get_kafka_lock() -> asyncio.Lock:
    global _kafka_lock, _kafka_lock_loop_id
    try:
        loop_id = id(asyncio.get_running_loop())
    except RuntimeError:
        loop_id = None
    if _kafka_lock is None or _kafka_lock_loop_id != loop_id:
        _kafka_lock = asyncio.Lock()
        _kafka_lock_loop_id = loop_id
    return _kafka_lock


async def _get_kafka_producer() -> Any | None:
    """Return started singleton AIOKafkaProducer for the active event loop, or None."""
    global _kafka_producer, _kafka_loop_id
    if AIOKafkaProducer is None:
        return None
    bootstrap = str(getattr(settings, "kafka_bootstrap_servers", "") or "").strip()
    if bootstrap.lower() in ("", "disabled", "off", "none", "false"):
        return None

    try:
        loop_id = id(asyncio.get_running_loop())
    except RuntimeError:
        return None

    if _kafka_producer is not None and _kafka_loop_id == loop_id:
        return _kafka_producer

    async with _get_kafka_lock():
        if _kafka_producer is not None and _kafka_loop_id == loop_id:
            return _kafka_producer
        if _kafka_producer is not None and _kafka_loop_id != loop_id:
            try:
                await _kafka_producer.stop()
            except Exception:
                pass
            _kafka_producer = None

        producer = AIOKafkaProducer(
            bootstrap_servers=bootstrap,
            acks="all",
            request_timeout_ms=5000,
        )
        await producer.start()
        _kafka_producer = producer
        _kafka_loop_id = loop_id
        return _kafka_producer


async def start_usage_producer() -> None:
    """Pre-warm AI usage Kafka producer on FastAPI startup (non-fatal if Kafka is offline)."""
    try:
        producer = await _get_kafka_producer()
        if producer is not None:
            logger.info(
                "AI usage Kafka producer started (topic=%s)",
                getattr(settings, "kafka_topic_ai_usage_events", "jobmatch.ai-usage-events"),
            )
    except Exception as exc:
        logger.warning("AI usage Kafka producer startup deferred (%s)", exc)


async def stop_usage_producer() -> None:
    """Flush & close AI usage Kafka producer and HTTP fallback client on shutdown."""
    global _kafka_producer, _kafka_loop_id, _http_client, _http_client_loop_id
    try:
        loop_id = id(asyncio.get_running_loop())
    except RuntimeError:
        loop_id = None
    if _kafka_producer is not None:
        if loop_id is not None and _kafka_loop_id == loop_id:
            try:
                await _kafka_producer.stop()
            except Exception as exc:
                logger.debug("AI usage Kafka producer stop warning: %s", exc)
        _kafka_producer = None
        _kafka_loop_id = None
    if _http_client is not None:
        if not _http_client.is_closed and loop_id is not None and _http_client_loop_id == loop_id:
            try:
                await _http_client.aclose()
            except Exception:
                pass
        _http_client = None
        _http_client_loop_id = None
    global _genai_client, _genai_client_key, _genai_client_loop_id
    _genai_client = None
    _genai_client_key = None
    _genai_client_loop_id = None


async def _publish_kafka_batch(merged: list[dict[str, Any]]) -> bool:
    topic = getattr(settings, "kafka_topic_ai_usage_events", "jobmatch.ai-usage-events")
    first = merged[0]
    partition_key = (
        first.get("sessionRef")
        or first.get("userId")
        or first.get("candidateId")
        or first.get("recruiterId")
        or str(uuid4())
    )
    payload = {
        "eventId": str(uuid4()),
        "source": "ai-service",
        "items": merged,
    }
    try:
        producer = await _get_kafka_producer()
        if producer is None:
            return False
        await producer.send_and_wait(
            topic,
            value=json.dumps(payload, default=str).encode("utf-8"),
            key=str(partition_key).encode("utf-8"),
        )
        return True
    except Exception as exc:
        logger.warning("Kafka AI usage publish failed, falling back to HTTP (%s)", exc)
        return False


async def _post_http_fallback(merged: list[dict[str, Any]]) -> None:
    base_url = getattr(settings, "java_core_url", "").rstrip("/")
    internal_key = getattr(settings, "ai_internal_key", "")
    if not base_url or not internal_key:
        return

    url = f"{base_url}/internal/billing/ai-usage/batch"
    headers = {"X-Internal-Key": internal_key, "Content-Type": "application/json"}
    try:
        client = _get_http_client()
        resp = await client.post(url, headers=headers, json={"items": merged})
        if resp.status_code >= 400:
            logger.debug("Billing telemetry HTTP fallback returned %s: %s", resp.status_code, resp.text[:200])
    except Exception as exc:
        logger.debug("Billing telemetry HTTP fallback skipped (%s)", exc)


async def _count_tokens_exact(model_id: str, texts: list[str]) -> int | None:
    """Resolve exact token count off-critical-path via Google's zero-cost count_tokens tokenizer."""
    global _genai_client, _genai_client_key, _genai_client_loop_id
    if genai is None or not texts:
        return None
    api_key = str(getattr(settings, "gemini_api_key", "") or "").strip()
    if not api_key:
        return None
    try:
        try:
            loop_id = id(asyncio.get_running_loop())
        except RuntimeError:
            loop_id = None
        if _genai_client is None or _genai_client_key != api_key or _genai_client_loop_id != loop_id:
            _genai_client = genai.Client(api_key=api_key)
            _genai_client_key = api_key
            _genai_client_loop_id = loop_id
        resp = await _genai_client.aio.models.count_tokens(
            model=model_id,
            contents=texts,
        )
        total = int(getattr(resp, "total_tokens", 0) or 0)
        return total if total > 0 else None
    except Exception as exc:
        logger.debug("Exact embedding count_tokens fallback to heuristic (%s)", exc)
        return None


async def _post_batch(items: list[dict[str, Any]]) -> None:
    if not items:
        return

    merged = _merge_batch_entries(items)
    for item in merged:
        raw_texts = item.pop("_rawTexts", None)
        item.pop("_rawText", None)
        if item.get("tokenSource") != "EXACT" and isinstance(raw_texts, list) and raw_texts:
            model_id = str(item.get("modelId") or getattr(settings, "gemini_embedding_model", "gemini-embedding-001"))
            exact_tokens = await _count_tokens_exact(model_id, raw_texts)
            if exact_tokens is not None and exact_tokens > 0:
                item["inputTokens"] = exact_tokens
                item["tokenSource"] = "EXACT"
        item.setdefault("idempotencyKey", f"ais:{uuid4()}"[:120])

    if await _publish_kafka_batch(merged):
        return
    await _post_http_fallback(merged)


def _str_uuid(val: UUID | str | None) -> str | None:
    return str(val) if val else None


@contextlib.asynccontextmanager
async def usage_scope(
    feature_key: str,
    *,
    user_id: UUID | str | None = None,
    candidate_id: UUID | str | None = None,
    job_id: UUID | str | None = None,
    recruiter_id: UUID | str | None = None,
    session_ref: str | None = None,
) -> AsyncIterator[UsageScopeContext]:
    """Track all Gemini / Embedding calls in the current async task and flush asynchronously on exit."""
    ctx = UsageScopeContext(
        feature_key=feature_key,
        user_id=_str_uuid(user_id),
        candidate_id=_str_uuid(candidate_id),
        job_id=_str_uuid(job_id),
        recruiter_id=_str_uuid(recruiter_id),
        session_ref=session_ref,
    )
    token = _current_scope.set(ctx)
    try:
        yield ctx
    finally:
        _current_scope.reset(token)
        if ctx.entries:
            _spawn_background(_post_batch(ctx.entries))
