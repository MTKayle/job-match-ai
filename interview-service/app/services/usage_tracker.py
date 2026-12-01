"""Asynchronous, Redis-buffered + Kafka settlement AI telemetry tracker for interview-service.

Architecture:
1. Live Voice / Turn Level (Non-blocking):
   - Gemini Live S2S (`gemini-3.8-live`) deduplicates chunk snapshots within a turn and
     commits once per completed/interrupted turn.
   - Gemini Transcribe Live (`gemini-3.5-transcribe-live`) commits exact or duration-based
     STT usage at the end of each candidate utterance.
   - Cascaded Flash Lite (`gemini-3.5-flash-lite`) and Interview Evaluator capture exact
     response `usage_metadata` via `usage_scope`.
   - When an interview `session_id` is present and Redis is configured, every turn/step
     fires an async pipeline (`HINCRBY` + `HSET` + `SADD`) to Redis (`ai:iv:usage:{sid}:*`)
     with ZERO PostgreSQL roundtrips during active interviews.

2. WebSocket Alive Lease:
   - `ai:iv:alive:{session_id}` is refreshed with TTL=90s on WebSocket connect and every
     30s PING heartbeat, and removed cleanly on WebSocket disconnect.

3. Atomic Lua Outbox Claim + End-of-Session Kafka Settlement:
   - On `complete_session` (or recovery flush), pending turn writes for `session_id` are
     drained, then an atomic Redis Lua script (`_CLAIM_SESSION_LUA`) reads all usage
     buckets + metadata hashes, deletes source keys, removes `session_id` from
     `ai:iv:active_sessions`, and writes an outbox snapshot `ai:iv:flushing:{sid}:{flush_id}`.
   - Once Kafka `send_and_wait` ACKs the single settlement event containing all modality
     buckets (`items` list) on topic `jobmatch.ai-usage-events`, the outbox key is deleted.

4. 20-Minute Crash / Abandon Recovery Cronjob (every 5 minutes):
   - Retries any stranded `ai:iv:flushing:*` outbox keys older than 60s.
   - Scans `ai:iv:active_sessions` and flushes sessions satisfying either:
     (A) DB `interview_sessions.status IN ('COMPLETED', 'CANCELLED', 'EXPIRED')`
         or `token_expires_at <= NOW()`
     (B) Redis `ai:iv:alive:{session_id}` missing AND `now - last_activity_ms >= 20m`
         (protecting brief Wi-Fi drops/reconnects while never leaking crashed sessions).
"""

from __future__ import annotations

import asyncio
import contextlib
import contextvars
import json
import logging
import time
from collections.abc import AsyncIterator, Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any
from uuid import UUID, uuid4

import httpx

try:
    from aiokafka import AIOKafkaProducer
except ImportError:  # pragma: no cover
    AIOKafkaProducer = None  # type: ignore[assignment,misc]

try:
    import redis.asyncio as aioredis
except ImportError:  # pragma: no cover
    aioredis = None  # type: ignore[assignment]

from sqlalchemy import select

from app.core.config import settings
import app.db.session as _db_session
from app.db.models import InterviewSession

logger = logging.getLogger(__name__)

_ACTIVE_SESSIONS_KEY = "ai:iv:active_sessions"
_FLUSHING_PREFIX = "ai:iv:flushing:"

_NUMERIC_METRIC_KEYS = (
    "inputTokens",
    "outputTokens",
    "cachedTokens",
    "thoughtsTokens",
    "audioInputTokens",
    "audioOutputTokens",
    "toolUseTokens",
    "durationSecs",
)

# Atomically move all session buckets + meta hash into an outbox key and clear source keys.
_CLAIM_SESSION_LUA = """
local active_key = KEYS[1]
local buckets_set_key = KEYS[2]
local meta_key = KEYS[3]
local flushing_key = KEYS[4]
local session_id = ARGV[1]
local flush_id = ARGV[2]
local created_at_ms = tonumber(ARGV[3]) or 0

local bucket_keys = redis.call('SMEMBERS', buckets_set_key)
if #bucket_keys == 0 then
    redis.call('SREM', active_key, session_id)
    redis.call('DEL', buckets_set_key, meta_key)
    return nil
end

local function hgetall_to_map(key)
    local raw = redis.call('HGETALL', key)
    local map = {}
    for i = 1, #raw, 2 do
        map[raw[i]] = raw[i + 1]
    end
    return map
end

local meta_map = hgetall_to_map(meta_key)
local claimed_buckets = {}
for _, bk in ipairs(bucket_keys) do
    local bmap = hgetall_to_map(bk)
    if next(bmap) ~= nil then
        table.insert(claimed_buckets, { key = bk, fields = bmap })
    end
    redis.call('DEL', bk)
end

redis.call('SREM', active_key, session_id)
redis.call('DEL', buckets_set_key, meta_key)

if #claimed_buckets == 0 then
    return nil
end

local payload = cjson.encode({
    session_id = session_id,
    flush_id = flush_id,
    created_at_ms = created_at_ms,
    meta = meta_map,
    buckets = claimed_buckets
})
redis.call('SET', flushing_key, payload)
return payload
"""

_background_tasks: set[asyncio.Task[Any]] = set()
_session_pending_writes: dict[str, set[asyncio.Task[Any]]] = {}

_http_client: httpx.AsyncClient | None = None
_http_client_loop_id: int | None = None

_redis_client: Any | None = None
_redis_loop_id: int | None = None

_kafka_producer: Any | None = None
_kafka_loop_id: int | None = None
_kafka_lock: asyncio.Lock | None = None
_kafka_lock_loop_id: int | None = None

_recovery_task: asyncio.Task[None] | None = None


@dataclass
class UsageScopeContext:
    feature_key: str
    user_id: str | None = None
    candidate_id: str | None = None
    job_id: str | None = None
    session_ref: str | None = None
    session_id: str | None = None
    entries: list[dict[str, Any]] = field(default_factory=list)


_current_scope: contextvars.ContextVar[UsageScopeContext | None] = contextvars.ContextVar(
    "interview_ai_usage_scope", default=None
)


def _alive_key(session_id: str) -> str:
    return f"ai:iv:alive:{session_id}"


def _meta_key(session_id: str) -> str:
    return f"ai:iv:meta:{session_id}"


def _buckets_key(session_id: str) -> str:
    return f"ai:iv:buckets:{session_id}"


def _flushing_key(session_id: str, flush_id: str) -> str:
    return f"{_FLUSHING_PREFIX}{session_id}:{flush_id}"


def _usage_bucket_key(session_id: str, feature_key: str, model_id: str, token_source: str) -> str:
    safe_model = model_id.replace(":", "_")
    return f"ai:iv:usage:{session_id}:{feature_key}:{safe_model}:{token_source}"


_DISABLED_VALUES = {"", "disabled", "off", "none", "false"}


def _is_redis_enabled() -> bool:
    val = str(getattr(settings, "redis_url", "") or "").strip()
    return val.lower() not in _DISABLED_VALUES and aioredis is not None


def _is_kafka_enabled() -> bool:
    val = str(getattr(settings, "kafka_bootstrap_servers", "") or "").strip()
    return val.lower() not in _DISABLED_VALUES and AIOKafkaProducer is not None


def _str_uuid(val: UUID | str | None) -> str | None:
    return str(val) if val else None


def _parse_uuid(val: str | UUID | None) -> UUID | None:
    if isinstance(val, UUID):
        return val
    if not val:
        return None
    try:
        return UUID(str(val).strip())
    except (ValueError, TypeError):
        return None


def _extract_session_id(payload: dict[str, Any]) -> str | None:
    direct = _str_uuid(payload.get("sessionId"))
    if _parse_uuid(direct) is not None:
        return direct
    meta = payload.get("metadataJson")
    if isinstance(meta, dict):
        from_meta = _str_uuid(meta.get("sessionId"))
        if _parse_uuid(from_meta) is not None:
            return from_meta
    ref = payload.get("sessionRef")
    if isinstance(ref, str) and ref:
        candidate = ref.split(":", 1)[0].strip()
        if _parse_uuid(candidate) is not None:
            return candidate
    return None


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


def _get_redis_client() -> Any | None:
    global _redis_client, _redis_loop_id
    if not _is_redis_enabled():
        return None
    try:
        loop_id = id(asyncio.get_running_loop())
    except RuntimeError:
        return None

    if _redis_client is not None and _redis_loop_id == loop_id:
        return _redis_client

    _redis_client = aioredis.from_url(
        settings.redis_url.strip(),
        decode_responses=True,
        socket_connect_timeout=1.0,
        socket_timeout=1.5,
    )
    _redis_loop_id = loop_id
    return _redis_client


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
    global _kafka_producer, _kafka_loop_id
    if not _is_kafka_enabled():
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
            _kafka_producer = None
            _kafka_loop_id = None

        producer = AIOKafkaProducer(
            bootstrap_servers=settings.kafka_bootstrap_servers.strip(),
            acks="all",
            request_timeout_ms=5000,
        )
        await producer.start()
        _kafka_producer = producer
        _kafka_loop_id = loop_id
        return _kafka_producer


def _spawn_background(coro: Any) -> asyncio.Task[Any] | None:
    try:
        task = asyncio.create_task(coro)
    except RuntimeError:
        if asyncio.iscoroutine(coro):
            coro.close()
        return None
    _background_tasks.add(task)
    task.add_done_callback(_background_tasks.discard)
    return task


def _spawn_session_write(session_id: str, coro: Any) -> asyncio.Task[Any] | None:
    try:
        task = asyncio.create_task(coro)
    except RuntimeError:
        if asyncio.iscoroutine(coro):
            coro.close()
        return None
    _background_tasks.add(task)
    pending = _session_pending_writes.setdefault(session_id, set())
    pending.add(task)

    def _done(t: asyncio.Task[Any]) -> None:
        _background_tasks.discard(t)
        bucket = _session_pending_writes.get(session_id)
        if bucket is not None:
            bucket.discard(t)
            if not bucket:
                _session_pending_writes.pop(session_id, None)

    task.add_done_callback(_done)
    return task


async def _drain_session_writes(session_id: str) -> None:
    """Wait briefly for any queued turn-level Redis writes of session_id on the active loop."""
    try:
        current_loop = asyncio.get_running_loop()
    except RuntimeError:
        return
    while True:
        bucket = _session_pending_writes.get(session_id, ())
        pending = [t for t in list(bucket) if not t.done() and t.get_loop() is current_loop]
        if not pending:
            break
        await asyncio.gather(*pending, return_exceptions=True)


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


async def _buffer_turn_in_redis(session_id: str, entry: dict[str, Any]) -> bool:
    """Accumulate one turn/call metric atomically inside Redis Hash buckets."""
    redis_client = _get_redis_client()
    if redis_client is None:
        return False

    feature_key = str(entry.get("featureKey") or "INTERVIEW_LLM").strip().upper()
    model_id = str(entry.get("modelId") or "gemini-3.8-live").strip().lower()
    token_source = str(entry.get("tokenSource") or "EXACT").strip().upper()
    bucket_key = _usage_bucket_key(session_id, feature_key, model_id, token_source)
    now_ms = int(time.time() * 1000)

    meta_updates: dict[str, str] = {"last_activity_ms": str(now_ms)}
    for field_name in ("userId", "candidateId", "jobId"):
        val = _str_uuid(entry.get(field_name))
        if val:
            meta_updates[field_name] = val

    try:
        pipe = redis_client.pipeline(transaction=False)
        for col in _NUMERIC_METRIC_KEYS:
            val = int(entry.get(col, 0) or 0)
            if val > 0:
                pipe.hincrby(bucket_key, col, val)
        if not entry.get("isHandoffFlush"):
            pipe.hincrby(bucket_key, "turnCount", 1)
        pipe.hincrby(bucket_key, "segmentCount", 1)
        pipe.hset(
            bucket_key,
            mapping={
                "featureKey": feature_key,
                "modelId": model_id,
                "tokenSource": token_source,
            },
        )
        pipe.sadd(_buckets_key(session_id), bucket_key)
        pipe.hset(_meta_key(session_id), mapping=meta_updates)
        pipe.sadd(_ACTIVE_SESSIONS_KEY, session_id)
        await pipe.execute()
        return True
    except Exception as exc:
        logger.warning("Redis turn buffer failed for session=%s (%s)", session_id, exc)
        return False


async def _dispatch_or_buffer_item(item: dict[str, Any]) -> None:
    session_id = _extract_session_id(item)
    if session_id and _is_redis_enabled():
        buffered = await _buffer_turn_in_redis(session_id, item)
        if buffered:
            return
    await _post_usage_batch([item])


def dispatch_usage_async(payload: dict[str, Any]) -> None:
    """Schedule non-blocking usage buffering (Redis) or direct Kafka/HTTP dispatch."""
    if not payload:
        return
    session_id = _extract_session_id(payload)
    if session_id and _is_redis_enabled():
        _spawn_session_write(session_id, _dispatch_or_buffer_item(dict(payload)))
    else:
        _spawn_background(_post_usage_batch([dict(payload)]))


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
        if scope.session_id:
            entry.setdefault("sessionId", scope.session_id)
        scope.entries.append(entry)
    else:
        entry.setdefault("featureKey", feature_override or "INTERVIEW_LLM")
        dispatch_usage_async(entry)


async def _publish_kafka_envelope(envelope: dict[str, Any], *, partition_key: str) -> bool:
    topic = getattr(settings, "kafka_topic_ai_usage_events", "jobmatch.ai-usage-events")
    try:
        producer = await _get_kafka_producer()
        if producer is None:
            return False
        await producer.send_and_wait(
            topic,
            value=json.dumps(envelope, default=str).encode("utf-8"),
            key=str(partition_key).encode("utf-8"),
        )
        return True
    except Exception as exc:
        logger.warning("Interview Kafka publish failed (%s)", exc)
        return False


async def _post_http_fallback(items: list[dict[str, Any]]) -> bool:
    base_url = getattr(settings, "core_backend_url", "").rstrip("/")
    internal_key = getattr(settings, "ai_internal_key", "")
    if not base_url or not internal_key or not items:
        return False

    url = f"{base_url}/internal/billing/ai-usage/batch"
    headers = {"X-Internal-Key": internal_key, "Content-Type": "application/json"}
    try:
        client = _get_http_client()
        resp = await client.post(url, headers=headers, json={"items": items})
        if resp.status_code >= 400:
            logger.debug("Interview billing HTTP fallback returned %s: %s", resp.status_code, resp.text[:200])
            return False
        return True
    except Exception as exc:
        logger.debug("Interview billing HTTP fallback skipped (%s)", exc)
        return False


async def _post_usage_batch(items: list[dict[str, Any]]) -> None:
    if not items:
        return
    normalized: list[dict[str, Any]] = []
    for raw in items:
        item = dict(raw)
        item.setdefault("idempotencyKey", f"iv:{uuid4()}"[:120])
        normalized.append(item)

    first = normalized[0]
    partition_key = (
        first.get("sessionId")
        or first.get("sessionRef")
        or first.get("userId")
        or first.get("candidateId")
        or str(uuid4())
    )
    envelope = {
        "eventId": str(uuid4()),
        "source": "interview-service",
        "items": normalized,
    }
    if await _publish_kafka_envelope(envelope, partition_key=str(partition_key)):
        return
    await _post_http_fallback(normalized)


def _build_settlement_items(claimed: dict[str, Any], *, reason: str) -> list[dict[str, Any]]:
    session_id = str(claimed["session_id"])
    flush_id = str(claimed["flush_id"])
    raw_meta = claimed.get("meta")
    meta = raw_meta if isinstance(raw_meta, dict) else {}
    raw_buckets = claimed.get("buckets")
    buckets = raw_buckets if isinstance(raw_buckets, list) else []

    items: list[dict[str, Any]] = []
    for idx, bucket in enumerate(buckets):
        if not isinstance(bucket, dict):
            continue
        fields = bucket.get("fields")
        if not isinstance(fields, dict) or not fields:
            continue

        feature_key = str(fields.get("featureKey") or "INTERVIEW_LLM").strip().upper()
        model_id = str(fields.get("modelId") or "gemini-3.8-live").strip().lower()
        token_source = str(fields.get("tokenSource") or "EXACT").strip().upper()
        turn_count = int(fields.get("turnCount") or 0)
        segment_count = int(fields.get("segmentCount") or turn_count or 1)
        handoff_count = int(meta.get("handoffCount") or 0) if feature_key == "INTERVIEW_S2S" else 0

        meta_json: dict[str, Any] = {
            "sessionId": session_id,
            "flushId": flush_id,
            "flushReason": reason,
            "turnCount": turn_count if turn_count > 0 else segment_count,
            "segmentCount": segment_count,
            "aggregatedFromRedis": True,
        }
        if feature_key == "INTERVIEW_S2S":
            meta_json["handoffCount"] = handoff_count

        item: dict[str, Any] = {
            "userId": meta.get("userId") or None,
            "candidateId": meta.get("candidateId") or None,
            "jobId": meta.get("jobId") or None,
            "featureKey": feature_key,
            "sessionRef": session_id[:100],
            "modelId": model_id,
            "tokenSource": token_source,
            "metadataJson": meta_json,
            "idempotencyKey": f"iv:{session_id[:36]}:{flush_id[:16]}:{feature_key}:{model_id}:{idx}"[:120],
        }
        for col in _NUMERIC_METRIC_KEYS:
            item[col] = int(fields.get(col) or 0)
        items.append(item)
    return items


async def _publish_claimed_payload(
    redis_client: Any,
    flushing_key: str,
    claimed: dict[str, Any],
    *,
    reason: str,
) -> bool:
    session_id = str(claimed["session_id"])
    flush_id = str(claimed["flush_id"])
    items = _build_settlement_items(claimed, reason=reason)
    if not items:
        try:
            await redis_client.delete(flushing_key)
        except Exception:
            pass
        return True

    envelope = {
        "eventId": flush_id,
        "source": "interview-service",
        "sessionId": session_id,
        "flushReason": reason,
        "items": items,
    }
    sent = await _publish_kafka_envelope(envelope, partition_key=session_id)
    if not sent and not _is_kafka_enabled():
        sent = await _post_http_fallback(items)

    if sent:
        try:
            await redis_client.delete(flushing_key)
        except Exception as exc:
            logger.debug("Failed deleting acked outbox key %s (%s)", flushing_key, exc)
        logger.info(
            "Flushed interview session settlement: session=%s flush=%s buckets=%d reason=%s",
            session_id,
            flush_id,
            len(items),
            reason,
        )
        return True
    return False


async def flush_session_to_kafka(session_id: UUID | str, *, reason: str = "complete_session") -> bool:
    """Atomically claim Redis session buckets via Lua outbox and publish 1 Kafka settlement event."""
    sid = str(session_id)
    await _drain_session_writes(sid)

    redis_client = _get_redis_client()
    if redis_client is None:
        return False

    flush_id = uuid4().hex
    now_ms = int(time.time() * 1000)
    flushing_key = _flushing_key(sid, flush_id)

    try:
        raw_claimed = await redis_client.eval(
            _CLAIM_SESSION_LUA,
            4,
            _ACTIVE_SESSIONS_KEY,
            _buckets_key(sid),
            _meta_key(sid),
            flushing_key,
            sid,
            flush_id,
            str(now_ms),
        )
    except Exception as exc:
        logger.warning("Lua atomic claim failed for session=%s (%s)", sid, exc)
        return False

    if not raw_claimed:
        return False

    try:
        claimed = json.loads(raw_claimed)
    except Exception as exc:
        logger.warning("Invalid claimed JSON payload for session=%s (%s)", sid, exc)
        return False

    return await _publish_claimed_payload(redis_client, flushing_key, claimed, reason=reason)


async def flush_session_if_finalized(
    session_id: UUID | str,
    *,
    completed: bool = False,
    db_session_factory: Callable[[], Any] | None = None,
) -> bool:
    """Flush immediately when session is COMPLETED/CANCELLED/EXPIRED; keep Redis buffer on transient drop."""
    sid = str(session_id)
    await _drain_session_writes(sid)

    if completed:
        return await flush_session_to_kafka(sid, reason="close_session_completed")

    session_uuid = _parse_uuid(sid)
    if session_uuid is None or not _is_redis_enabled():
        return False

    factory = db_session_factory or _db_session.SessionLocal
    try:
        async with factory() as db:
            stmt = select(InterviewSession.status, InterviewSession.token_expires_at).where(
                InterviewSession.id == session_uuid
            )
            row = (await db.execute(stmt)).first()
            if row is None:
                return False
            db_status, token_expires_at = row[0], row[1]
            now_utc = datetime.now(UTC)
            expired = False
            if token_expires_at is not None:
                exp = token_expires_at if token_expires_at.tzinfo else token_expires_at.replace(tzinfo=UTC)
                expired = exp <= now_utc
            if db_status in ("COMPLETED", "CANCELLED", "EXPIRED") or expired:
                return await flush_session_to_kafka(sid, reason="close_session_finalized")
    except Exception as exc:
        logger.debug("Finalized-status check skipped for session=%s (%s)", sid, exc)
    return False


async def touch_session_alive(session_id: UUID | str) -> None:
    """Refresh Redis WebSocket alive key with TTL=90s."""
    redis_client = _get_redis_client()
    if redis_client is None:
        return
    ttl = max(30, int(getattr(settings, "usage_alive_ttl_seconds", 90)))
    try:
        await redis_client.set(_alive_key(str(session_id)), "1", ex=ttl)
    except Exception as exc:
        logger.debug("touch_session_alive skipped for %s (%s)", session_id, exc)


async def clear_session_alive(session_id: UUID | str) -> None:
    """Delete Redis alive key upon clean WebSocket disconnect."""
    redis_client = _get_redis_client()
    if redis_client is None:
        return
    try:
        await redis_client.delete(_alive_key(str(session_id)))
    except Exception as exc:
        logger.debug("clear_session_alive skipped for %s (%s)", session_id, exc)


def schedule_touch_session_alive(session_id: UUID | str) -> None:
    if _is_redis_enabled():
        _spawn_background(touch_session_alive(session_id))


def schedule_clear_session_alive(session_id: UUID | str) -> None:
    if _is_redis_enabled():
        _spawn_background(clear_session_alive(session_id))


async def run_crash_recovery_once(
    *,
    now_ms: int | None = None,
    db_session_factory: Callable[[], Any] | None = None,
) -> int:
    """Recover stranded outbox events and flush completed or >=20m abandoned sessions."""
    redis_client = _get_redis_client()
    if redis_client is None:
        return 0

    current_ms = now_ms if now_ms is not None else int(time.time() * 1000)
    current_dt = datetime.fromtimestamp(current_ms / 1000.0, tz=UTC)
    idle_threshold_ms = max(60, int(getattr(settings, "usage_idle_timeout_seconds", 1200))) * 1000
    flushed_count = 0

    # 1. Retry stranded outbox keys (ai:iv:flushing:*) older than 60s
    try:
        async for fkey in redis_client.scan_iter(match=f"{_FLUSHING_PREFIX}*", count=100):
            raw_val = await redis_client.get(fkey)
            if not raw_val:
                continue
            try:
                claimed = json.loads(raw_val)
            except Exception:
                await redis_client.delete(fkey)
                continue
            created_ms = int(claimed.get("created_at_ms") or 0)
            if current_ms - created_ms >= 60_000:
                if await _publish_claimed_payload(redis_client, fkey, claimed, reason="outbox_retry"):
                    flushed_count += 1
    except Exception as exc:
        logger.warning("Crash recovery outbox scan error: %s", exc)

    # 2. Scan active buffered sessions
    try:
        active_ids = sorted(await redis_client.smembers(_ACTIVE_SESSIONS_KEY))
    except Exception as exc:
        logger.warning("Crash recovery active_sessions scan error: %s", exc)
        return flushed_count

    if not active_ids:
        return flushed_count

    # Batch-check InterviewSession statuses from DB in one query
    db_states: dict[str, tuple[str, datetime | None]] = {}
    uuid_list = [u for u in (_parse_uuid(sid) for sid in active_ids) if u is not None]
    if uuid_list:
        factory = db_session_factory or _db_session.SessionLocal
        try:
            async with factory() as db:
                stmt = select(
                    InterviewSession.id,
                    InterviewSession.status,
                    InterviewSession.token_expires_at,
                ).where(InterviewSession.id.in_(uuid_list))
                rows = (await db.execute(stmt)).all()
                for r_id, r_status, r_exp in rows:
                    db_states[str(r_id)] = (str(r_status or ""), r_exp)
        except Exception as exc:
            logger.warning("Crash recovery DB status batch query failed (%s)", exc)

    for sid in active_ids:
        cond_a = False
        if sid in db_states:
            db_status, token_exp = db_states[sid]
            token_expired = False
            if token_exp is not None:
                exp_utc = token_exp if token_exp.tzinfo else token_exp.replace(tzinfo=UTC)
                token_expired = exp_utc <= current_dt
            if db_status in ("COMPLETED", "CANCELLED", "EXPIRED") or token_expired:
                cond_a = True

        if cond_a:
            if await flush_session_to_kafka(sid, reason="recovery_db_closed"):
                flushed_count += 1
            continue

        # Condition B: WebSocket alive key expired AND idle >= 20 minutes (default 1200s)
        try:
            alive_exists = await redis_client.exists(_alive_key(sid))
            if alive_exists:
                continue
            last_raw = await redis_client.hget(_meta_key(sid), "last_activity_ms")
            last_ms = int(last_raw or 0)
            if last_ms > 0 and (current_ms - last_ms) >= idle_threshold_ms:
                if await flush_session_to_kafka(sid, reason="recovery_idle_timeout"):
                    flushed_count += 1
        except Exception as exc:
            logger.warning("Crash recovery check failed for session=%s (%s)", sid, exc)

    return flushed_count


async def run_crash_recovery_loop() -> None:
    interval = max(30, int(getattr(settings, "usage_recovery_interval_seconds", 300)))
    try:
        while True:
            await asyncio.sleep(interval)
            try:
                recovered = await run_crash_recovery_once()
                if recovered > 0:
                    logger.info("Interview usage crash recovery flushed %d session(s)", recovered)
            except Exception as exc:
                logger.warning("Interview usage recovery tick error: %s", exc)
    except asyncio.CancelledError:
        pass


async def start_usage_runtime() -> None:
    """Start Kafka producer + 5-minute crash recovery cronjob on FastAPI startup."""
    global _recovery_task
    if _is_kafka_enabled():
        try:
            await _get_kafka_producer()
            logger.info(
                "Interview AI usage Kafka producer started (topic=%s)",
                getattr(settings, "kafka_topic_ai_usage_events", "jobmatch.ai-usage-events"),
            )
        except Exception as exc:
            logger.warning("Interview Kafka producer startup deferred (%s)", exc)

    if _is_redis_enabled() and (_recovery_task is None or _recovery_task.done()):
        _recovery_task = asyncio.create_task(
            run_crash_recovery_loop(), name="interview-usage-crash-recovery"
        )
        logger.info(
            "Interview Redis usage recovery loop started (interval=%ss, idle_timeout=%ss)",
            getattr(settings, "usage_recovery_interval_seconds", 300),
            getattr(settings, "usage_idle_timeout_seconds", 1200),
        )


async def stop_usage_runtime() -> None:
    """Stop recovery cronjob, drain in-flight background writes on current loop, and close clients."""
    global _recovery_task, _kafka_producer, _kafka_loop_id, _redis_client, _redis_loop_id, _http_client, _http_client_loop_id

    try:
        current_loop = asyncio.get_running_loop()
    except RuntimeError:
        current_loop = None
    loop_id = id(current_loop) if current_loop is not None else None

    if _recovery_task is not None:
        if current_loop is not None and _recovery_task.get_loop() is current_loop:
            _recovery_task.cancel()
            try:
                await _recovery_task
            except asyncio.CancelledError:
                pass
        _recovery_task = None

    same_loop_tasks = []
    for task in list(_background_tasks):
        if task.done() or (current_loop is not None and task.get_loop() is not current_loop):
            _background_tasks.discard(task)
        else:
            same_loop_tasks.append(task)
    if same_loop_tasks:
        await asyncio.gather(*same_loop_tasks, return_exceptions=True)

    if _kafka_producer is not None:
        if loop_id is not None and _kafka_loop_id == loop_id:
            try:
                await _kafka_producer.stop()
            except Exception:
                pass
        _kafka_producer = None
        _kafka_loop_id = None

    if _redis_client is not None:
        if loop_id is not None and _redis_loop_id == loop_id:
            try:
                await _redis_client.aclose()
            except Exception:
                pass
        _redis_client = None
        _redis_loop_id = None

    if _http_client is not None:
        if not _http_client.is_closed and loop_id is not None and _http_client_loop_id == loop_id:
            try:
                await _http_client.aclose()
            except Exception:
                pass
        _http_client = None
        _http_client_loop_id = None


@contextlib.asynccontextmanager
async def usage_scope(
    feature_key: str,
    *,
    user_id: UUID | str | None = None,
    candidate_id: UUID | str | None = None,
    job_id: UUID | str | None = None,
    session_ref: str | None = None,
    session_id: UUID | str | None = None,
) -> AsyncIterator[UsageScopeContext]:
    sid_str = _str_uuid(session_id)
    if sid_str is None and isinstance(session_ref, str) and session_ref:
        prefix = session_ref.split(":", 1)[0].strip()
        if _parse_uuid(prefix) is not None:
            sid_str = prefix

    ctx = UsageScopeContext(
        feature_key=feature_key,
        user_id=_str_uuid(user_id),
        candidate_id=_str_uuid(candidate_id),
        job_id=_str_uuid(job_id),
        session_ref=session_ref,
        session_id=sid_str,
    )
    token = _current_scope.set(ctx)
    try:
        yield ctx
    finally:
        _current_scope.reset(token)
        for entry in ctx.entries:
            if sid_str:
                entry.setdefault("sessionId", sid_str)
            dispatch_usage_async(entry)


async def _increment_handoff_meta_in_redis(session_id: str) -> None:
    """Increment handoffCount on session metadata hash without emitting a synthetic 0-token turn."""
    redis_client = _get_redis_client()
    if redis_client is None:
        return
    try:
        pipe = redis_client.pipeline(transaction=False)
        pipe.hincrby(_meta_key(session_id), "handoffCount", 1)
        pipe.hset(_meta_key(session_id), "last_activity_ms", str(int(time.time() * 1000)))
        await pipe.execute()
    except Exception as exc:
        logger.debug("Redis handoffCount increment skipped for session=%s (%s)", session_id, exc)


class LiveSessionUsageAccumulator:
    """Deduplicates chunk-level Live API usageMetadata updates inside a single turn.

    Commits each finished/interrupted turn ONCE to `dispatch_usage_async` -> Redis buffer
    (or direct Kafka/HTTP fallback if Redis is disabled), and handles pre-handoff
    flushes without inflating logical turnCount.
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
        self._handoff_count: int = 0
        self._committed_turns: int = 0
        self._total_prompt_tokens: int = 0
        self._total_response_tokens: int = 0

    def observe(self, usage_meta: Any) -> None:
        """Store latest usage snapshot for the currently streaming model turn."""
        if usage_meta is not None:
            self._pending_meta = usage_meta

    def record_handoff(self, *, duration_secs: int = 0) -> dict[str, Any] | None:
        """Record a WebSocket session handoff and flush any pending pre-handoff usage.

        Pre-handoff tool/rogue usage from the closing WebSocket is billed and summed
        accurately into the session bucket without incrementing logical `turnCount`.
        """
        self._handoff_count += 1
        if _parse_uuid(self.session_id) is not None and _is_redis_enabled():
            _spawn_session_write(self.session_id, _increment_handoff_meta_in_redis(self.session_id))
        return self.commit_turn(
            duration_secs=duration_secs,
            interrupted=False,
            is_handoff_flush=True,
        )

    def commit_turn(
        self,
        *,
        duration_secs: int = 0,
        interrupted: bool = False,
        is_handoff_flush: bool = False,
    ) -> dict[str, Any] | None:
        """Finalize current turn snapshot and fire non-blocking turn buffer/telemetry."""
        if self._pending_meta is None:
            return None

        meta = self._pending_meta
        self._pending_meta = None
        entry = extract_usage_metadata(meta, self.model_id, duration_secs=duration_secs)
        if not entry:
            return None

        self._total_prompt_tokens += int(entry["inputTokens"])
        self._total_response_tokens += int(entry["outputTokens"])

        entry["featureKey"] = self.feature_key
        entry["sessionId"] = self.session_id
        entry["candidateId"] = self.candidate_id
        entry["jobId"] = self.job_id

        if is_handoff_flush:
            entry["isHandoffFlush"] = True
            entry["sessionRef"] = f"{self.session_id}:h{self._handoff_count}"[:100]
            entry["metadataJson"] = {
                "sessionId": self.session_id,
                "handoffIndex": self._handoff_count,
                "isHandoffFlush": True,
                "interrupted": interrupted,
            }
        else:
            self._turn_seq += 1
            self._committed_turns += 1
            entry["sessionRef"] = f"{self.session_id}:t{self._turn_seq}"[:100]
            entry["metadataJson"] = {
                "sessionId": self.session_id,
                "turnIndex": self._turn_seq,
                "interrupted": interrupted,
            }
        dispatch_usage_async(entry)
        return entry
