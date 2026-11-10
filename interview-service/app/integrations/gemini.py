from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import Mapping
from typing import TypeVar

from google import genai
from google.genai import types
from pydantic import BaseModel

from app.core.config import settings
from app.integrations.providers import AIProvider

logger = logging.getLogger(__name__)

T = TypeVar("T", bound=BaseModel)

_TRANSIENT_KEYWORDS = ("503", "429", "UNAVAILABLE", "ResourceExhausted", "high demand", "temporarily unavailable")


class GeminiAIProvider(AIProvider):
    """Google Gemini AI Provider implementing text generation,
    structured output extraction, and vector embeddings using the official google-genai SDK
    with automatic exponential backoff retry for transient network and API spike errors.
    """

    def __init__(
        self,
        api_key: str | None = None,
        model_name: str | None = None,
        embedding_model: str | None = None,
    ) -> None:
        key = api_key if api_key is not None else settings.gemini_api_key
        self.api_key = key.strip() if key else ""
        self.model_name = model_name or settings.gemini_model
        self.embedding_model = embedding_model or settings.gemini_embedding_model

        if self.api_key:
            self.client: genai.Client | None = genai.Client(api_key=self.api_key)
        else:
            self.client = None
            logger.warning(
                "GEMINI_API_KEY is not set. GeminiAIProvider initialized in mock/fallback mode."
            )

    async def generate(self, prompt: str, *, metadata: Mapping[str, object] | None = None) -> str:
        """Generate free-form text using Gemini model with retry."""
        if not self.client:
            logger.debug("Generating mock text response for prompt: %s...", prompt[:40])
            return f"[Mock Gemini] Response for: {prompt[:80]}"

        max_retries = 3
        delay = 1.0
        for attempt in range(max_retries):
            try:
                response = await self.client.aio.models.generate_content(
                    model=self.model_name,
                    contents=prompt,
                )
                return response.text or ""
            except Exception as exc:
                err_str = str(exc)
                is_transient = any(k in err_str for k in _TRANSIENT_KEYWORDS)
                if is_transient and attempt < max_retries - 1:
                    logger.warning(
                        "Gemini generate transient error (attempt %d/%d): %s. Retrying in %.1fs...",
                        attempt + 1,
                        max_retries,
                        exc,
                        delay,
                    )
                    await asyncio.sleep(delay)
                    delay *= 2.0
                else:
                    logger.error("Gemini text generation failed: %s", exc)
                    raise

        return ""

    async def generate_structured(
        self,
        prompt: str,
        schema: type[T],
        *,
        metadata: Mapping[str, object] | None = None,
    ) -> T:
        """Generate structured JSON response adhering strictly to a Pydantic schema with retry."""
        if not self.client:
            logger.debug("Generating mock structured response for schema: %s", schema.__name__)
            try:
                return schema.model_validate({})
            except Exception:
                return schema.model_construct()

        max_retries = 3
        delay = 1.0
        for attempt in range(max_retries):
            try:
                config = types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=schema,
                )
                response = await self.client.aio.models.generate_content(
                    model=self.model_name,
                    contents=prompt,
                    config=config,
                )
                raw_text = response.text or "{}"
                data = json.loads(raw_text)
                return schema.model_validate(data)
            except Exception as exc:
                err_str = str(exc)
                is_transient = any(k in err_str for k in _TRANSIENT_KEYWORDS)
                if is_transient and attempt < max_retries - 1:
                    logger.warning(
                        "Gemini structured generation transient error (attempt %d/%d): %s. Retrying in %.1fs...",
                        attempt + 1,
                        max_retries,
                        exc,
                        delay,
                    )
                    await asyncio.sleep(delay)
                    delay *= 2.0
                else:
                    logger.error("Gemini structured generation failed: %s", exc)
                    raise

        raise RuntimeError("Gemini structured generation exhausted retries.")

    async def generate_embedding(
        self,
        text: str,
        *,
        task_type: str | None = "RETRIEVAL_DOCUMENT",
    ) -> list[float]:
        """Generate vector embedding (768 dimensions) using embedding model with retry."""
        if not self.client:
            logger.debug("Generating mock vector (768 dims) for text: %s...", text[:40])
            return [0.0] * 768

        max_retries = 3
        delay = 1.0
        for attempt in range(max_retries):
            try:
                config = types.EmbedContentConfig(
                    output_dimensionality=768,
                    task_type=task_type,
                )
                result = await self.client.aio.models.embed_content(
                    model=self.embedding_model,
                    contents=text,
                    config=config,
                )

                if result.embeddings and len(result.embeddings) > 0 and result.embeddings[0].values:
                    return list(result.embeddings[0].values)

                return [0.0] * 768
            except Exception as exc:
                err_str = str(exc)
                is_transient = any(k in err_str for k in _TRANSIENT_KEYWORDS)
                if is_transient and attempt < max_retries - 1:
                    logger.warning(
                        "Gemini embedding transient error (attempt %d/%d): %s. Retrying in %.1fs...",
                        attempt + 1,
                        max_retries,
                        exc,
                        delay,
                    )
                    await asyncio.sleep(delay)
                    delay *= 2.0
                else:
                    logger.error("Gemini embedding generation failed: %s", exc)
                    raise

        return [0.0] * 768
