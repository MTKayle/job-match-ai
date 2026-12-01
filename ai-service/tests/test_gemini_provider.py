from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.integrations.gemini import GeminiAIProvider
from pydantic import BaseModel


class DummySchema(BaseModel):
    name: str = "Software Engineer"
    skills: list[str] = ["Python", "FastAPI"]


@pytest.mark.asyncio
async def test_gemini_provider_mock_mode_when_no_key() -> None:
    provider = GeminiAIProvider(api_key="")
    assert provider.client is None

    # Test text generation in mock mode
    text = await provider.generate("Hello world")
    assert "Mock Gemini" in text

    # Test structured generation in mock mode
    res = await provider.generate_structured("Extract job", DummySchema)
    assert isinstance(res, DummySchema)

    # Test embedding generation in mock mode
    emb = await provider.generate_embedding("Some candidate resume text")
    assert len(emb) == 768
    assert emb[0] == 0.0


@pytest.mark.asyncio
async def test_gemini_provider_generate_with_client() -> None:
    with patch("google.genai.Client") as mock_client_cls:
        mock_client = MagicMock()
        mock_client_cls.return_value = mock_client

        mock_resp = MagicMock()
        mock_resp.text = "This is a real Gemini response"
        mock_client.aio.models.generate_content = AsyncMock(return_value=mock_resp)

        provider = GeminiAIProvider(api_key="AIzaSyDummyKey123")
        assert provider.client is not None

        result = await provider.generate("Tell me about Java")
        assert result == "This is a real Gemini response"
        mock_client.aio.models.generate_content.assert_called_once()


@pytest.mark.asyncio
async def test_gemini_provider_generate_structured_with_client() -> None:
    with patch("google.genai.Client") as mock_client_cls:
        mock_client = MagicMock()
        mock_client_cls.return_value = mock_client

        mock_resp = MagicMock()
        mock_resp.text = '{"name": "Backend Developer", "skills": ["Java", "Spring Boot"]}'
        mock_client.aio.models.generate_content = AsyncMock(return_value=mock_resp)

        provider = GeminiAIProvider(api_key="AIzaSyDummyKey123")
        structured = await provider.generate_structured("Extract resume", DummySchema)

        assert isinstance(structured, DummySchema)
        assert structured.name == "Backend Developer"
        assert structured.skills == ["Java", "Spring Boot"]


@pytest.mark.asyncio
async def test_gemini_provider_generate_embedding_with_client() -> None:
    with patch("google.genai.Client") as mock_client_cls:
        mock_client = MagicMock()
        mock_client_cls.return_value = mock_client

        dummy_values = [0.123] * 768
        mock_emb_obj = MagicMock()
        mock_emb_obj.values = dummy_values
        mock_resp = MagicMock()
        mock_resp.embeddings = [mock_emb_obj]
        mock_client.aio.models.embed_content = AsyncMock(return_value=mock_resp)

        provider = GeminiAIProvider(api_key="AIzaSyDummyKey123")
        vector = await provider.generate_embedding("Senior Java Engineer with Kafka experience")

        assert len(vector) == 768
        assert vector[0] == 0.123
        mock_client.aio.models.embed_content.assert_called_once()


@pytest.mark.asyncio
async def test_gemini_provider_failover_on_503_unavailable() -> None:
    with patch("google.genai.Client") as mock_client_cls, patch("asyncio.sleep", return_value=None):
        mock_client = MagicMock()
        mock_client_cls.return_value = mock_client

        # Simulate: model1 fails twice with 503 UNAVAILABLE, then model2 succeeds
        err_503 = Exception("503 UNAVAILABLE. {'error': {'code': 503, 'message': 'This model is currently experiencing high demand.'}}")
        mock_success_resp = MagicMock()
        mock_success_resp.text = '{"name": "Resilient Engineer", "skills": ["Python", "FastAPI"]}'

        mock_client.aio.models.generate_content = AsyncMock(
            side_effect=[err_503, err_503, mock_success_resp]
        )

        provider = GeminiAIProvider(
            api_key="AIzaSyDummyKey123",
            model_name="primary-model",
            fallback_models=["fallback-model-1", "fallback-model-2"],
        )

        structured = await provider.generate_structured("Extract resume", DummySchema)
        assert isinstance(structured, DummySchema)
        assert structured.name == "Resilient Engineer"
        assert structured.skills == ["Python", "FastAPI"]
        # Called 3 times: 2 on primary, 1 on fallback
        assert mock_client.aio.models.generate_content.call_count == 3


@pytest.mark.asyncio
async def test_gemini_provider_generate_text_failover_on_503() -> None:
    with patch("google.genai.Client") as mock_client_cls, patch("asyncio.sleep", return_value=None):
        mock_client = MagicMock()
        mock_client_cls.return_value = mock_client

        err_503 = Exception("503 UNAVAILABLE. High demand spike.")
        mock_success_resp = MagicMock()
        mock_success_resp.text = "Text response from fallback model"

        mock_client.aio.models.generate_content = AsyncMock(
            side_effect=[err_503, err_503, mock_success_resp]
        )

        provider = GeminiAIProvider(
            api_key="AIzaSyDummyKey123",
            model_name="primary-model",
            fallback_models=["fallback-model"],
        )

        result = await provider.generate("Tell me a story")
        assert result == "Text response from fallback model"
        assert mock_client.aio.models.generate_content.call_count == 3


@pytest.mark.asyncio
async def test_gemini_provider_exhausts_all_fallbacks() -> None:
    with patch("google.genai.Client") as mock_client_cls, patch("asyncio.sleep", return_value=None):
        mock_client = MagicMock()
        mock_client_cls.return_value = mock_client

        err_503 = Exception("503 UNAVAILABLE. Persistent high demand.")
        mock_client.aio.models.generate_content = AsyncMock(side_effect=err_503)

        provider = GeminiAIProvider(
            api_key="AIzaSyDummyKey123",
            model_name="primary-model",
            fallback_models=["fallback-1"],
        )

        with pytest.raises(Exception, match="503 UNAVAILABLE"):
            await provider.generate_structured("Extract resume", DummySchema)


@pytest.mark.asyncio
async def test_gemini_provider_failover_on_404_not_found() -> None:
    """When a model returns 404 NOT_FOUND / no longer available, it immediately fails over without retrying."""
    with patch("google.genai.Client") as mock_client_cls, patch("asyncio.sleep", return_value=None):
        mock_client = MagicMock()
        mock_client_cls.return_value = mock_client

        err_404 = Exception("404 NOT_FOUND. {'error': {'code': 404, 'message': 'This model is no longer available to new users.'}}")
        mock_success_resp = MagicMock()
        mock_success_resp.text = '{"name": "Auto Resilient Engineer", "skills": ["Python"]}'

        # Model 1 fails immediately with 404, Model 2 succeeds
        mock_client.aio.models.generate_content = AsyncMock(
            side_effect=[err_404, mock_success_resp]
        )

        provider = GeminiAIProvider(
            api_key="AIzaSyDummyKey123",
            model_name="deprecated-model-1",
            fallback_models=["gemini-3.8-flash"],
        )

        structured = await provider.generate_structured("Extract CV", DummySchema)
        assert isinstance(structured, DummySchema)
        assert structured.name == "Auto Resilient Engineer"
        # Should only call twice (1 on deprecated model, then immediately 1 on gemini-3.8-flash)
        assert mock_client.aio.models.generate_content.call_count == 2


