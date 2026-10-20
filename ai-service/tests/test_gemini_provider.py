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
