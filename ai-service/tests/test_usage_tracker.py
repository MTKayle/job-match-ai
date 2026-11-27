from __future__ import annotations

import json
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest

from app.services.usage_tracker import (
    _merge_batch_entries,
    _post_batch,
    extract_embedding_usage,
    extract_generate_usage,
    record_in_current_scope,
    usage_scope,
)


def _mock_generate_response(prompt_tok=1200, cand_tok=350, cached_tok=200, thoughts_tok=80):
    return SimpleNamespace(
        usage_metadata=SimpleNamespace(
            prompt_token_count=prompt_tok,
            candidates_token_count=cand_tok,
            cached_content_token_count=cached_tok,
            thoughts_token_count=thoughts_tok,
            tool_use_prompt_token_count=0,
            prompt_tokens_details=[SimpleNamespace(modality="TEXT", token_count=prompt_tok)],
            candidates_tokens_details=[SimpleNamespace(modality="TEXT", token_count=cand_tok)],
        )
    )


def test_extract_generate_usage_reads_exact_tokens_and_thoughts():
    resp = _mock_generate_response()
    usage = extract_generate_usage(resp, "gemini-3.5-flash-lite")
    assert usage is not None
    assert usage["modelId"] == "gemini-3.5-flash-lite"
    assert usage["inputTokens"] == 1200
    assert usage["outputTokens"] == 350
    assert usage["cachedTokens"] == 200
    assert usage["thoughtsTokens"] == 80
    assert usage["tokenSource"] == "EXACT"


def test_extract_embedding_usage_prefers_sdk_statistics():
    emb_res = SimpleNamespace(
        embeddings=[SimpleNamespace(statistics=SimpleNamespace(token_count=412))]
    )
    usage = extract_embedding_usage(emb_res, "short text", "gemini-embedding-001")
    assert usage["inputTokens"] == 412
    assert usage["tokenSource"] == "EXACT"


def test_merge_batch_entries_consolidates_section_embeddings():
    entries = [
        {"featureKey": "CV_EMBEDDING", "modelId": "gemini-embedding-001", "tokenSource": "EXACT", "inputTokens": 100, "outputTokens": 0},
        {"featureKey": "CV_EMBEDDING", "modelId": "gemini-embedding-001", "tokenSource": "EXACT", "inputTokens": 250, "outputTokens": 0},
        {"featureKey": "CV_EMBEDDING", "modelId": "gemini-embedding-001", "tokenSource": "EXACT", "inputTokens": 150, "outputTokens": 0},
    ]
    merged = _merge_batch_entries(entries)
    assert len(merged) == 1
    assert merged[0]["inputTokens"] == 500
    assert merged[0]["metadataJson"]["callCount"] == 3


@pytest.mark.asyncio
async def test_usage_scope_dispatches_non_blocking_batch_on_exit():
    with patch("app.services.usage_tracker._post_batch", new_callable=AsyncMock) as mock_post:
        async with usage_scope("CV_EXTRACTION", candidate_id="cand-1", session_ref="cv:1"):
            record_in_current_scope(extract_generate_usage(_mock_generate_response(), "gemini-3.5-flash-lite"))
            # Not flushed until scope exits
            mock_post.assert_not_called()
        # Allow scheduled task one event loop tick
        import asyncio
        await asyncio.sleep(0)
        mock_post.assert_called_once()
        sent = mock_post.call_args[0][0]
        assert sent[0]["featureKey"] == "CV_EXTRACTION"
        assert sent[0]["candidateId"] == "cand-1"


@pytest.mark.asyncio
async def test_post_batch_publishes_to_kafka_with_idempotency_key():
    fake_producer = AsyncMock()
    entry = extract_generate_usage(_mock_generate_response(), "gemini-3.5-flash-lite")
    assert entry is not None
    entry["featureKey"] = "CV_EXTRACTION"
    entry["candidateId"] = "cand-42"
    entry["sessionRef"] = "cv:42"

    with (
        patch("app.services.usage_tracker._get_kafka_producer", new=AsyncMock(return_value=fake_producer)),
        patch("app.services.usage_tracker._post_http_fallback", new_callable=AsyncMock) as mock_http,
    ):
        await _post_batch([entry])

    fake_producer.send_and_wait.assert_awaited_once()
    topic = fake_producer.send_and_wait.call_args[0][0]
    kwargs = fake_producer.send_and_wait.call_args[1]
    assert topic == "jobmatch.ai-usage-events"
    assert kwargs["key"] == b"cv:42"
    body = json.loads(kwargs["value"].decode("utf-8"))
    assert body["source"] == "ai-service"
    assert len(body["items"]) == 1
    assert body["items"][0]["idempotencyKey"].startswith("ais:")
    mock_http.assert_not_awaited()


@pytest.mark.asyncio
async def test_post_batch_falls_back_to_http_when_kafka_unavailable():
    entry = extract_generate_usage(_mock_generate_response(), "gemini-3.5-flash-lite")
    assert entry is not None
    entry["featureKey"] = "AI_SCREENING"
    entry["candidateId"] = "cand-99"

    with (
        patch("app.services.usage_tracker._get_kafka_producer", new=AsyncMock(return_value=None)),
        patch("app.services.usage_tracker._post_http_fallback", new_callable=AsyncMock) as mock_http,
    ):
        await _post_batch([entry])

    mock_http.assert_awaited_once()
    sent_items = mock_http.call_args[0][0]
    assert len(sent_items) == 1
    assert sent_items[0]["idempotencyKey"].startswith("ais:")


@pytest.mark.asyncio
async def test_post_batch_resolves_exact_embedding_tokens_via_count_tokens_without_leaking_raw_texts():
    fake_producer = AsyncMock()
    e1 = extract_embedding_usage(SimpleNamespace(embeddings=[]), "Python FastAPI PostgreSQL", "gemini-embedding-001")
    e2 = extract_embedding_usage(SimpleNamespace(embeddings=[]), "Senior Backend Engineer", "gemini-embedding-001")
    for e in (e1, e2):
        e["featureKey"] = "CV_EMBEDDING"
        e["candidateId"] = "cand-7"
        e["sessionRef"] = "cv:7"

    with (
        patch("app.services.usage_tracker._count_tokens_exact", new=AsyncMock(return_value=11)) as mock_ct,
        patch("app.services.usage_tracker._get_kafka_producer", new=AsyncMock(return_value=fake_producer)),
    ):
        await _post_batch([e1, e2])

    mock_ct.assert_awaited_once_with("gemini-embedding-001", ["Python FastAPI PostgreSQL", "Senior Backend Engineer"])
    body = json.loads(fake_producer.send_and_wait.call_args[1]["value"].decode("utf-8"))
    item = body["items"][0]
    assert item["inputTokens"] == 11
    assert item["tokenSource"] == "EXACT"
    assert item["metadataJson"]["callCount"] == 2
    assert "_rawText" not in item
    assert "_rawTexts" not in item


@pytest.mark.asyncio
async def test_post_batch_keeps_estimated_fallback_when_count_tokens_unavailable():
    fake_producer = AsyncMock()
    e1 = extract_embedding_usage(SimpleNamespace(embeddings=[]), "A" * 40, "gemini-embedding-001")
    e1["featureKey"] = "PROFILE_EMBEDDING"
    e1["candidateId"] = "cand-8"

    with (
        patch("app.services.usage_tracker._count_tokens_exact", new=AsyncMock(return_value=None)),
        patch("app.services.usage_tracker._get_kafka_producer", new=AsyncMock(return_value=fake_producer)),
    ):
        await _post_batch([e1])

    body = json.loads(fake_producer.send_and_wait.call_args[1]["value"].decode("utf-8"))
    item = body["items"][0]
    assert item["inputTokens"] == 10
    assert item["tokenSource"] == "ESTIMATED"
    assert "_rawTexts" not in item
