from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest

from app.services.usage_tracker import (
    _merge_batch_entries,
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
