from __future__ import annotations

import asyncio
import json
import logging
import random
from collections.abc import Mapping
from typing import TypeVar

from google import genai
from google.genai import types
from pydantic import BaseModel

from app.core.config import settings
from app.integrations.providers import AIProvider

logger = logging.getLogger(__name__)

T = TypeVar("T", bound=BaseModel)

_TRANSIENT_KEYWORDS = (
    "503",
    "429",
    "UNAVAILABLE",
    "ResourceExhausted",
    "high demand",
    "temporarily unavailable",
    "overloaded",
    "Too Many Requests",
    "rate limit",
    "DeadlineExceeded",
    "504",
    "timeout",
    "timed out",
    "ReadTimeout",
    "ConnectTimeout",
)

_MODEL_UNAVAILABLE_KEYWORDS = (
    "404",
    "NOT_FOUND",
    "no longer available",
    "not found",
    "deprecated",
    "unsupported model",
)


class GeminiAIProvider(AIProvider):
    """Google Gemini AI Provider implementing text generation,
    structured output extraction, and vector embeddings using the official google-genai SDK
    with resilient multi-model failover and exponential backoff retry.
    """

    def __init__(
        self,
        api_key: str | None = None,
        model_name: str | None = None,
        fallback_models: list[str] | None = None,
        embedding_model: str | None = None,
    ) -> None:
        key = api_key if api_key is not None else settings.gemini_api_key
        self.api_key = key.strip() if key else ""
        self.model_name = model_name or settings.gemini_model

        raw_fallbacks = (
            fallback_models
            if fallback_models is not None
            else getattr(settings, "gemini_fallback_models", [])
        )
        candidates: list[str] = [self.model_name]
        for m in raw_fallbacks:
            if m and m not in candidates:
                candidates.append(m)
        self.model_pool = candidates

        self.embedding_model = embedding_model or settings.gemini_embedding_model
        self.max_retries = getattr(settings, "gemini_max_retries", 3)
        self.retry_delay = getattr(settings, "gemini_retry_delay", 1.5)
        timeout_secs = float(getattr(settings, "gemini_timeout_seconds", 30.0) or 30.0)
        timeout_ms = int(max(5.0, timeout_secs) * 1000)

        if self.api_key:
            self.client: genai.Client | None = genai.Client(
                api_key=self.api_key,
                http_options=types.HttpOptions(timeout=timeout_ms),
            )
        else:
            self.client = None
            logger.warning(
                "GEMINI_API_KEY is not set. GeminiAIProvider initialized in mock/fallback mode."
            )

    async def generate(self, prompt: str, *, metadata: Mapping[str, object] | None = None) -> str:
        """Generate free-form text using Gemini model with multi-model failover and retry."""
        if not self.client:
            logger.debug("Generating mock text response for prompt: %s...", prompt[:40])
            return f"[Mock Gemini] Response for: {prompt[:80]}"

        last_exception: Exception | None = None
        total_models = len(self.model_pool)

        for model_idx, current_model in enumerate(self.model_pool):
            delay = self.retry_delay
            model_attempts = 2 if total_models > 1 else self.max_retries

            for attempt in range(model_attempts):
                try:
                    response = await self.client.aio.models.generate_content(
                        model=current_model,
                        contents=prompt,
                    )
                    try:
                        from app.services.usage_tracker import (
                            extract_generate_usage,
                            record_in_current_scope,
                        )
                        record_in_current_scope(extract_generate_usage(response, current_model))
                    except Exception:
                        pass
                    return response.text or ""
                except Exception as exc:
                    last_exception = exc
                    err_str = str(exc)

                    # If model is 404 / deprecated / no longer available, fail over immediately to next model
                    is_unavailable = any(k in err_str for k in _MODEL_UNAVAILABLE_KEYWORDS)
                    if is_unavailable:
                        has_next = model_idx + 1 < total_models
                        if has_next:
                            next_model = self.model_pool[model_idx + 1]
                            logger.warning(
                                "Model '%s' is not available (%s). Failing over immediately to next model: '%s'...",
                                current_model,
                                exc,
                                next_model,
                            )
                            break
                        else:
                            logger.error(
                                "Model '%s' is not available and no fallback models remain: %s",
                                current_model,
                                exc,
                            )
                            raise

                    is_transient = any(k in err_str for k in _TRANSIENT_KEYWORDS)

                    if is_transient:
                        logger.warning(
                            "Gemini generate transient error on model '%s' (attempt %d/%d): %s.",
                            current_model,
                            attempt + 1,
                            model_attempts,
                            exc,
                        )
                        if attempt < model_attempts - 1:
                            jitter = random.uniform(0.1, 0.4)
                            await asyncio.sleep(delay + jitter)
                            delay *= 2.0
                        else:
                            has_next = model_idx + 1 < total_models
                            if has_next:
                                next_model = self.model_pool[model_idx + 1]
                                logger.warning(
                                    "Transient error persists on model '%s'. Failing over to fallback model: '%s'...",
                                    current_model,
                                    next_model,
                                )
                    else:
                        logger.error(
                            "Non-transient error in Gemini text generation on model '%s': %s",
                            current_model,
                            exc,
                        )
                        raise

        logger.error(
            "Gemini text generation exhausted all fallback models (%s): %s",
            self.model_pool,
            last_exception,
        )
        if last_exception:
            raise last_exception
        return ""

    async def generate_structured(
        self,
        prompt: str,
        schema: type[T],
        *,
        metadata: Mapping[str, object] | None = None,
    ) -> T:
        """Generate structured JSON response adhering strictly to a Pydantic schema
        with multi-model failover and exponential backoff retry.
        """
        if not self.client:
            logger.debug("Generating mock structured response for schema: %s", schema.__name__)
            try:
                return schema.model_validate({})
            except Exception:
                return schema.model_construct()

        last_exception: Exception | None = None
        total_models = len(self.model_pool)

        for model_idx, current_model in enumerate(self.model_pool):
            delay = self.retry_delay
            model_attempts = 2 if total_models > 1 else self.max_retries

            for attempt in range(model_attempts):
                try:
                    config = types.GenerateContentConfig(
                        response_mime_type="application/json",
                        response_schema=schema,
                    )
                    response = await self.client.aio.models.generate_content(
                        model=current_model,
                        contents=prompt,
                        config=config,
                    )
                    try:
                        from app.services.usage_tracker import (
                            extract_generate_usage,
                            record_in_current_scope,
                        )
                        record_in_current_scope(extract_generate_usage(response, current_model))
                    except Exception:
                        pass
                    raw_text = response.text or "{}"
                    data = json.loads(raw_text)
                    return schema.model_validate(data)
                except Exception as exc:
                    last_exception = exc
                    err_str = str(exc)

                    # If model is 404 / deprecated / no longer available, fail over immediately to next model
                    is_unavailable = any(k in err_str for k in _MODEL_UNAVAILABLE_KEYWORDS)
                    if is_unavailable:
                        has_next = model_idx + 1 < total_models
                        if has_next:
                            next_model = self.model_pool[model_idx + 1]
                            logger.warning(
                                "Model '%s' is not available (%s). Failing over immediately to next model: '%s'...",
                                current_model,
                                exc,
                                next_model,
                            )
                            break
                        else:
                            logger.error(
                                "Model '%s' is not available and no fallback models remain: %s",
                                current_model,
                                exc,
                            )
                            raise

                    is_transient = any(k in err_str for k in _TRANSIENT_KEYWORDS)

                    if is_transient:
                        logger.warning(
                            "Gemini structured generation transient error on model '%s' (attempt %d/%d): %s.",
                            current_model,
                            attempt + 1,
                            model_attempts,
                            exc,
                        )
                        if attempt < model_attempts - 1:
                            jitter = random.uniform(0.1, 0.4)
                            await asyncio.sleep(delay + jitter)
                            delay *= 2.0
                        else:
                            has_next = model_idx + 1 < total_models
                            if has_next:
                                next_model = self.model_pool[model_idx + 1]
                                logger.warning(
                                    "Transient error persists on model '%s'. Failing over to fallback model: '%s'...",
                                    current_model,
                                    next_model,
                                )
                    else:
                        logger.error(
                            "Non-transient error in Gemini structured generation on model '%s': %s",
                            current_model,
                            exc,
                        )
                        raise

        logger.error(
            "Gemini structured generation exhausted all fallback models (%s): %s",
            self.model_pool,
            last_exception,
        )
        if last_exception:
            raise last_exception
        raise RuntimeError("Gemini structured generation failed on all models.")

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

        max_retries = self.max_retries
        delay = self.retry_delay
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
                try:
                    from app.services.usage_tracker import (
                        extract_embedding_usage,
                        record_in_current_scope,
                    )
                    record_in_current_scope(extract_embedding_usage(result, text, self.embedding_model))
                except Exception:
                    pass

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
                    jitter = random.uniform(0.1, 0.4)
                    await asyncio.sleep(delay + jitter)
                    delay *= 2.0
                else:
                    logger.error("Gemini embedding generation failed: %s", exc)
                    raise

        return [0.0] * 768
