from __future__ import annotations

import asyncio
import os
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch
from uuid import uuid4

import pytest
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import settings
from app.db.models import InterviewSession
from app.services import usage_tracker
from app.services.usage_tracker import (
    LiveSessionUsageAccumulator,
    _alive_key,
    _buffer_turn_in_redis,
    _buckets_key,
    _meta_key,
    extract_usage_metadata,
    flush_session_to_kafka,
    run_crash_recovery_once,
    usage_scope,
)
from app.voice.base import SessionContext


def _mock_live_usage(prompt_tok=900, resp_tok=420, thoughts_tok=60, audio_out_tok=380):
    return SimpleNamespace(
        prompt_token_count=prompt_tok,
        response_token_count=resp_tok,
        cached_content_token_count=0,
        thoughts_token_count=thoughts_tok,
        tool_use_prompt_token_count=10,
        prompt_tokens_details=[SimpleNamespace(modality="TEXT", token_count=prompt_tok)],
        response_tokens_details=[
            SimpleNamespace(modality="TEXT", token_count=resp_tok - audio_out_tok),
            SimpleNamespace(modality="AUDIO", token_count=audio_out_tok),
        ],
    )


def test_extract_live_usage_splits_audio_and_text_modalities():
    entry = extract_usage_metadata(_mock_live_usage(), "gemini-3.8-live", duration_secs=8)
    assert entry is not None
    assert entry["inputTokens"] == 900
    assert entry["outputTokens"] == 420
    assert entry["audioInputTokens"] == 0
    assert entry["audioOutputTokens"] == 380
    assert entry["thoughtsTokens"] == 60
    assert entry["toolUseTokens"] == 10
    assert entry["durationSecs"] == 8
    assert entry["tokenSource"] == "EXACT"


def test_live_accumulator_deduplicates_chunks_within_single_turn():
    dispatched: list[dict] = []

    with patch("app.services.usage_tracker.dispatch_usage_async", side_effect=dispatched.append):
        acc = LiveSessionUsageAccumulator(
            session_id="11111111-1111-1111-1111-111111111111",
            candidate_id="22222222-2222-2222-2222-222222222222",
            model_id="gemini-3.8-live",
        )
        # Simulate 3 streaming server chunks in Turn 1 carrying incremental usage snapshots
        acc.observe(_mock_live_usage(prompt_tok=900, resp_tok=120, audio_out_tok=100))
        acc.observe(_mock_live_usage(prompt_tok=900, resp_tok=250, audio_out_tok=220))
        acc.observe(_mock_live_usage(prompt_tok=900, resp_tok=420, audio_out_tok=380))
        assert len(dispatched) == 0

        # Only ONE commit on turn_complete!
        committed = acc.commit_turn(duration_secs=7, interrupted=False)
        assert committed is not None
        assert len(dispatched) == 1
        assert dispatched[0]["outputTokens"] == 420
        assert dispatched[0]["audioOutputTokens"] == 380
        assert dispatched[0]["sessionRef"] == "11111111-1111-1111-1111-111111111111:t1"

        # Repeated commit without new chunks does nothing
        assert acc.commit_turn(duration_secs=0) is None
        assert len(dispatched) == 1

        # Turn 2 commits separately with :t2
        acc.observe(_mock_live_usage(prompt_tok=1450, resp_tok=300, audio_out_tok=260))
        acc.commit_turn(duration_secs=5, interrupted=True)
        assert len(dispatched) == 2
        assert dispatched[1]["inputTokens"] == 1450
        assert dispatched[1]["sessionRef"] == "11111111-1111-1111-1111-111111111111:t2"
        assert dispatched[1]["metadataJson"]["interrupted"] is True


def test_session_context_accepts_candidate_and_job_ids():
    cid = uuid4()
    jid = uuid4()
    ctx = SessionContext(session_id=uuid4(), candidate_id=cid, job_id=jid)
    assert ctx.candidate_id == cid
    assert ctx.job_id == jid


async def _connect_local_redis_or_skip():
    import redis.asyncio as aioredis

    env_url = (os.getenv("REDIS_URL") or "").strip()
    redis_url = (
        env_url
        if env_url.startswith(("redis://", "rediss://", "unix://"))
        else "redis://localhost:6379/0"
    )
    client = None
    try:
        client = aioredis.from_url(redis_url, decode_responses=True, socket_connect_timeout=1.0)
        await client.ping()
    except Exception:
        if client is not None:
            await client.aclose()
        pytest.skip(f"Redis at {redis_url} not running")
    return client, redis_url


async def _cleanup_redis_session(redis_client, sid: str) -> None:
    keys = [
        _alive_key(sid),
        _meta_key(sid),
        _buckets_key(sid),
    ]
    async for k in redis_client.scan_iter(match=f"ai:iv:*:{sid}*"):
        keys.append(k)
    await redis_client.srem("ai:iv:active_sessions", sid)
    if keys:
        await redis_client.delete(*set(keys))


@pytest.mark.asyncio
async def test_redis_turn_buffer_atomic_lua_claim_and_single_kafka_settlement(monkeypatch):
    redis_client, redis_url = await _connect_local_redis_or_skip()
    sid = str(uuid4())
    cand_id = str(uuid4())
    job_id = str(uuid4())
    published: list[dict] = []

    async def _fake_publish(envelope: dict, *, partition_key: str) -> bool:
        published.append({"envelope": envelope, "key": partition_key})
        return True

    monkeypatch.setattr(settings, "redis_url", redis_url)
    monkeypatch.setattr(settings, "kafka_bootstrap_servers", "localhost:9092")
    monkeypatch.setattr(usage_tracker, "_redis_client", redis_client)
    monkeypatch.setattr(usage_tracker, "_redis_loop_id", id(asyncio.get_running_loop()))

    try:
        with patch("app.services.usage_tracker._publish_kafka_envelope", side_effect=_fake_publish):
            # Buffer 2 S2S turns + 1 STT turn + 1 Evaluation turn into Redis
            await _buffer_turn_in_redis(
                sid,
                {
                    "featureKey": "INTERVIEW_S2S",
                    "modelId": "gemini-3.8-live",
                    "tokenSource": "EXACT",
                    "candidateId": cand_id,
                    "jobId": job_id,
                    "inputTokens": 500,
                    "outputTokens": 200,
                    "audioOutputTokens": 180,
                    "durationSecs": 4,
                },
            )
            await _buffer_turn_in_redis(
                sid,
                {
                    "featureKey": "INTERVIEW_S2S",
                    "modelId": "gemini-3.8-live",
                    "tokenSource": "EXACT",
                    "candidateId": cand_id,
                    "jobId": job_id,
                    "inputTokens": 700,
                    "outputTokens": 300,
                    "audioOutputTokens": 260,
                    "durationSecs": 6,
                },
            )
            await _buffer_turn_in_redis(
                sid,
                {
                    "featureKey": "INTERVIEW_STT",
                    "modelId": "gemini-3.5-transcribe-live",
                    "tokenSource": "ESTIMATED",
                    "candidateId": cand_id,
                    "jobId": job_id,
                    "inputTokens": 250,
                    "outputTokens": 30,
                    "audioInputTokens": 250,
                    "durationSecs": 10,
                },
            )
            async with usage_scope(
                "INTERVIEW_EVALUATION",
                candidate_id=cand_id,
                job_id=job_id,
                session_id=sid,
                session_ref=f"{sid}:eval",
            ) as scope:
                scope.entries.append(
                    {
                        "featureKey": "INTERVIEW_EVALUATION",
                        "modelId": "gemini-3.5-flash-lite",
                        "tokenSource": "EXACT",
                        "candidateId": cand_id,
                        "jobId": job_id,
                        "sessionRef": f"{sid}:eval",
                        "inputTokens": 1200,
                        "outputTokens": 450,
                    }
                )

            # Concurrent double-flush: only ONE wins Lua claim -> 1 Kafka event total!
            res1, res2 = await asyncio.gather(
                flush_session_to_kafka(sid, reason="complete_session"),
                flush_session_to_kafka(sid, reason="close_session"),
            )
            assert (res1, res2) in ((True, False), (False, True))
            assert len(published) == 1
            env = published[0]["envelope"]
            assert published[0]["key"] == sid
            assert env["source"] == "interview-service"
            by_feat = {it["featureKey"]: it for it in env["items"]}
            assert set(by_feat.keys()) == {"INTERVIEW_S2S", "INTERVIEW_STT", "INTERVIEW_EVALUATION"}
            assert by_feat["INTERVIEW_S2S"]["inputTokens"] == 1200
            assert by_feat["INTERVIEW_S2S"]["outputTokens"] == 500
            assert by_feat["INTERVIEW_S2S"]["audioOutputTokens"] == 440
            assert by_feat["INTERVIEW_S2S"]["durationSecs"] == 10
            assert by_feat["INTERVIEW_S2S"]["metadataJson"]["turnCount"] == 2
            assert by_feat["INTERVIEW_STT"]["inputTokens"] == 250
            assert by_feat["INTERVIEW_EVALUATION"]["outputTokens"] == 450
            assert by_feat["INTERVIEW_S2S"]["idempotencyKey"].startswith(f"iv:{sid}:")
            # Source + flushing keys deleted after ACK
            assert await redis_client.sismember("ai:iv:active_sessions", sid) == 0
            assert await redis_client.scard(_buckets_key(sid)) == 0
            stray = [k async for k in redis_client.scan_iter(match=f"ai:iv:flushing:{sid}:*")]
            assert stray == []
    finally:
        monkeypatch.setattr(usage_tracker, "_redis_client", None)
        monkeypatch.setattr(usage_tracker, "_redis_loop_id", None)
        await _cleanup_redis_session(redis_client, sid)
        await redis_client.aclose()


@pytest.mark.asyncio
async def test_outbox_retry_and_20_minute_crash_recovery_conditions(db_engine, monkeypatch):
    redis_client, redis_url = await _connect_local_redis_or_skip()
    session_factory = async_sessionmaker(db_engine, expire_on_commit=False, class_=AsyncSession)

    sid_idle_20m = uuid4()
    sid_idle_15m = uuid4()
    sid_alive = uuid4()
    sid_cancelled = uuid4()
    cand_id = uuid4()
    job_id = uuid4()

    async with session_factory() as db:
        for sid, status_val in (
            (sid_idle_20m, "ACTIVE"),
            (sid_idle_15m, "ACTIVE"),
            (sid_alive, "ACTIVE"),
            (sid_cancelled, "CANCELLED"),
        ):
            db.add(
                InterviewSession(
                    id=sid,
                    candidate_id=cand_id,
                    job_id=uuid4(),
                    status=status_val,
                    token_expires_at=datetime.now(UTC) + timedelta(hours=1),
                )
            )
        await db.commit()

    monkeypatch.setattr(settings, "redis_url", redis_url)
    monkeypatch.setattr(settings, "kafka_bootstrap_servers", "localhost:9092")
    monkeypatch.setattr(settings, "usage_idle_timeout_seconds", 1200)
    monkeypatch.setattr(usage_tracker, "_redis_client", redis_client)
    monkeypatch.setattr(usage_tracker, "_redis_loop_id", id(asyncio.get_running_loop()))

    try:
        for sid in (sid_idle_20m, sid_idle_15m, sid_alive, sid_cancelled):
            await _buffer_turn_in_redis(
                str(sid),
                {
                    "featureKey": "INTERVIEW_S2S",
                    "modelId": "gemini-3.8-live",
                    "tokenSource": "EXACT",
                    "inputTokens": 300,
                    "outputTokens": 120,
                },
            )

        now_ms = int(datetime.now(UTC).timestamp() * 1000)
        # Backdate activity timestamps explicitly
        await redis_client.hset(_meta_key(str(sid_idle_20m)), "last_activity_ms", str(now_ms - 1_205_000))  # 20m5s
        await redis_client.hset(_meta_key(str(sid_idle_15m)), "last_activity_ms", str(now_ms - 900_000))    # 15m
        await redis_client.hset(_meta_key(str(sid_alive)), "last_activity_ms", str(now_ms - 1_500_000))      # 25m BUT alive!
        await redis_client.set(_alive_key(str(sid_alive)), "1", ex=90)
        await redis_client.hset(_meta_key(str(sid_cancelled)), "last_activity_ms", str(now_ms - 5_000))      # 5s ago, CANCELLED

        # Simulate Kafka outage during direct flush on a 5th session -> leaves ai:iv:flushing outbox
        sid_outbox = uuid4()
        await _buffer_turn_in_redis(
            str(sid_outbox),
            {"featureKey": "INTERVIEW_STT", "modelId": "gemini-3.5-transcribe-live", "inputTokens": 100},
        )
        with patch("app.services.usage_tracker._publish_kafka_envelope", new=AsyncMock(return_value=False)):
            ok = await flush_session_to_kafka(str(sid_outbox), reason="complete_session")
            assert ok is False
        outbox_keys = [k async for k in redis_client.scan_iter(match=f"ai:iv:flushing:{sid_outbox}:*")]
        assert len(outbox_keys) == 1

        published_sessions: list[str] = []

        async def _ok_publish(envelope: dict, *, partition_key: str) -> bool:
            published_sessions.append(partition_key)
            return True

        with patch("app.services.usage_tracker._publish_kafka_envelope", side_effect=_ok_publish):
            flushed = await run_crash_recovery_once(
                now_ms=now_ms,
                db_session_factory=session_factory,
            )

        assert str(sid_idle_20m) in published_sessions
        assert str(sid_cancelled) in published_sessions
        assert str(sid_idle_15m) not in published_sessions
        assert str(sid_alive) not in published_sessions

        # Now advance synthetic clock >60s to verify stranded outbox key recovery!
        with patch("app.services.usage_tracker._publish_kafka_envelope", side_effect=_ok_publish):
            future_ms = now_ms + 70_000
            flushed2 = await run_crash_recovery_once(
                now_ms=future_ms,
                db_session_factory=session_factory,
            )
        assert str(sid_outbox) in published_sessions
        assert flushed2 >= 1
        leftover = [k async for k in redis_client.scan_iter(match=f"ai:iv:flushing:{sid_outbox}:*")]
        assert leftover == []
    finally:
        monkeypatch.setattr(usage_tracker, "_redis_client", None)
        monkeypatch.setattr(usage_tracker, "_redis_loop_id", None)
        for s in (sid_idle_20m, sid_idle_15m, sid_alive, sid_cancelled, sid_outbox):
            await _cleanup_redis_session(redis_client, str(s))
        await redis_client.aclose()


def _mock_live_usage_with_audio_in(
    prompt_tok=900, audio_in_tok=200, resp_tok=320, thoughts_tok=50, audio_out_tok=280
):
    return SimpleNamespace(
        prompt_token_count=prompt_tok,
        response_token_count=resp_tok,
        cached_content_token_count=0,
        thoughts_token_count=thoughts_tok,
        tool_use_prompt_token_count=0,
        prompt_tokens_details=[
            SimpleNamespace(modality="TEXT", token_count=max(0, prompt_tok - audio_in_tok)),
            SimpleNamespace(modality="AUDIO", token_count=audio_in_tok),
        ],
        response_tokens_details=[
            SimpleNamespace(modality="TEXT", token_count=max(0, resp_tok - audio_out_tok)),
            SimpleNamespace(modality="AUDIO", token_count=audio_out_tok),
        ],
    )


@pytest.mark.asyncio
async def test_handoff_accumulator_and_parallel_stt_settle_accurately_without_turn_inflation(monkeypatch):
    """Verify multi-handoff S2S + parallel STT + evaluation aggregate into exact per-feature session logs.

    Ensures:
      1. Pre-handoff usage from closing WebSocket is billed without inflating logical `turnCount`.
      2. Handoffs without pending usage still increment `handoffCount` accurately.
      3. Post-handoff fresh WebSocket usage (with reset audio_in) sums seamlessly with pre-handoff tokens.
      4. Parallel STT (`INTERVIEW_STT`) and S2S (`INTERVIEW_S2S`) aggregate into 1 bucket each per session.
    """
    redis_client, redis_url = await _connect_local_redis_or_skip()
    sid = str(uuid4())
    cand_id = str(uuid4())
    job_id = str(uuid4())
    published: list[dict] = []

    async def _fake_publish(envelope: dict, *, partition_key: str) -> bool:
        published.append({"envelope": envelope, "key": partition_key})
        return True

    monkeypatch.setattr(settings, "redis_url", redis_url)
    monkeypatch.setattr(settings, "kafka_bootstrap_servers", "localhost:9092")
    monkeypatch.setattr(usage_tracker, "_redis_client", redis_client)
    monkeypatch.setattr(usage_tracker, "_redis_loop_id", id(asyncio.get_running_loop()))

    try:
        with patch("app.services.usage_tracker._publish_kafka_envelope", side_effect=_fake_publish):
            acc = LiveSessionUsageAccumulator(
                session_id=sid,
                candidate_id=cand_id,
                job_id=job_id,
                model_id="gemini-3.8-live",
            )

            # Turn 1 (normal spoken turn on WS #1)
            acc.observe(_mock_live_usage_with_audio_in(prompt_tok=2500, audio_in_tok=0, resp_tok=260, thoughts_tok=80, audio_out_tok=220))
            t1 = acc.commit_turn(duration_secs=8, interrupted=False)
            assert t1 is not None and t1["sessionRef"] == f"{sid}:t1"

            # Parallel STT Turn 1
            usage_tracker.dispatch_usage_async({
                "featureKey": "INTERVIEW_STT",
                "modelId": "gemini-3.5-transcribe-live",
                "tokenSource": "ESTIMATED",
                "sessionId": sid,
                "candidateId": cand_id,
                "jobId": job_id,
                "sessionRef": f"{sid}:stt:t1",
                "inputTokens": 75,
                "outputTokens": 12,
                "audioInputTokens": 75,
                "durationSecs": 3,
            })

            # Turn 2 triggers Handoff #1: WS #1 produced tool-call usage before closing -> WS #2 speaks Q2
            acc.observe(_mock_live_usage_with_audio_in(prompt_tok=3400, audio_in_tok=220, resp_tok=40, thoughts_tok=50, audio_out_tok=0))
            h1 = acc.record_handoff(duration_secs=0)
            assert h1 is not None
            assert h1["isHandoffFlush"] is True
            assert h1["sessionRef"] == f"{sid}:h1"

            # WS #2 speaks Turn 2 with reset audio_in = 0!
            acc.observe(_mock_live_usage_with_audio_in(prompt_tok=1800, audio_in_tok=0, resp_tok=240, thoughts_tok=60, audio_out_tok=210))
            t2 = acc.commit_turn(duration_secs=7, interrupted=False)
            assert t2 is not None and t2["sessionRef"] == f"{sid}:t2"

            # Parallel STT Turn 2
            usage_tracker.dispatch_usage_async({
                "featureKey": "INTERVIEW_STT",
                "modelId": "gemini-3.5-transcribe-live",
                "tokenSource": "ESTIMATED",
                "sessionId": sid,
                "candidateId": cand_id,
                "jobId": job_id,
                "sessionRef": f"{sid}:stt:t2",
                "inputTokens": 125,
                "outputTokens": 20,
                "audioInputTokens": 125,
                "durationSecs": 5,
            })

            # Turn 3 triggers Handoff #2 with NO pending usage on WS #2 yet, then WS #3 speaks Turn 3
            h2 = acc.record_handoff(duration_secs=0)
            assert h2 is None
            acc.observe(_mock_live_usage_with_audio_in(prompt_tok=1900, audio_in_tok=0, resp_tok=250, thoughts_tok=40, audio_out_tok=215))
            t3 = acc.commit_turn(duration_secs=7, interrupted=False)
            assert t3 is not None and t3["sessionRef"] == f"{sid}:t3"

            assert acc._committed_turns == 3
            assert acc._handoff_count == 2

            ok = await flush_session_to_kafka(sid, reason="complete_session")
            assert ok is True
            assert len(published) == 1

            items = published[0]["envelope"]["items"]
            by_feat = {it["featureKey"]: it for it in items}
            assert set(by_feat.keys()) == {"INTERVIEW_S2S", "INTERVIEW_STT"}

            s2s = by_feat["INTERVIEW_S2S"]
            # Exact sum: 2500 (t1) + 3400 (h1) + 1800 (t2) + 1900 (t3) = 9600
            assert s2s["inputTokens"] == 9600
            assert s2s["audioInputTokens"] == 220
            assert s2s["outputTokens"] == 260 + 40 + 240 + 250
            assert s2s["audioOutputTokens"] == 220 + 210 + 215
            assert s2s["thoughtsTokens"] == 80 + 50 + 60 + 40
            assert s2s["durationSecs"] == 8 + 7 + 7
            # turnCount reflects 3 logical turns (NOT 4), segmentCount = 4 commits, handoffCount = 2!
            assert s2s["metadataJson"]["turnCount"] == 3
            assert s2s["metadataJson"]["segmentCount"] == 4
            assert s2s["metadataJson"]["handoffCount"] == 2

            stt = by_feat["INTERVIEW_STT"]
            assert stt["inputTokens"] == 200
            assert stt["audioInputTokens"] == 200
            assert stt["outputTokens"] == 32
            assert stt["durationSecs"] == 8
            assert stt["metadataJson"]["turnCount"] == 2
    finally:
        monkeypatch.setattr(usage_tracker, "_redis_client", None)
        monkeypatch.setattr(usage_tracker, "_redis_loop_id", None)
        await _cleanup_redis_session(redis_client, sid)
        await redis_client.aclose()
