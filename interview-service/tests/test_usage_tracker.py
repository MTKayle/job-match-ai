from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import patch

from app.services.usage_tracker import LiveSessionUsageAccumulator, extract_usage_metadata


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
