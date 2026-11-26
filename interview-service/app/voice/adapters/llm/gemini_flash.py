"""Gemini Flash LLM Adapter implementation for Cascaded Voice Provider."""

from __future__ import annotations

import asyncio
import logging
from collections.abc import AsyncIterator
from typing import Any, TypeVar

from pydantic import BaseModel

from app.core.config import settings
from app.integrations.gemini import GeminiAIProvider
from app.voice.adapters.llm.base import LLMAdapter

logger = logging.getLogger(__name__)

T = TypeVar("T", bound=BaseModel)


class GeminiFlashLLMAdapter(LLMAdapter):
    """LLM adapter wrapping Gemini 3.5 Flash Lite with streaming generation support."""

    def __init__(
        self,
        model_name: str | None = None,
        api_key: str | None = None,
        provider: GeminiAIProvider | None = None,
    ) -> None:
        self.model_name = model_name or getattr(settings, "gemini_model", "gemini-3.5-flash-lite")
        self.api_key = api_key
        if provider is not None:
            self._provider = provider
        else:
            self._provider = GeminiAIProvider(api_key=api_key, model_name=self.model_name)

    @property
    def provider(self) -> GeminiAIProvider:
        return self._provider

    async def generate(self, prompt: str) -> str:
        """Generate complete text response with exponential retry."""
        return await self._provider.generate(prompt)

    async def generate_structured(self, prompt: str, schema: type[Any]) -> Any:
        """Generate structured response validated against a Pydantic schema."""
        return await self._provider.generate_structured(prompt, schema)

    async def generate_streaming(self, prompt: str) -> AsyncIterator[str]:
        """Stream text tokens incrementally for real-time sentence segmentation & TTS."""
        if not self._provider.client:
            # Fallback mock streaming for tests / unauthenticated environments
            mock_text = f"Cảm ơn bạn đã chia sẻ. Hãy tiếp tục giải thích thêm về kinh nghiệm của bạn đối với yêu cầu này."
            words = mock_text.split(" ")
            for i, word in enumerate(words):
                yield word + (" " if i < len(words) - 1 else "")
                await asyncio.sleep(0.01)
            return

        max_retries = 3
        delay = 1.0
        for attempt in range(max_retries):
            last_usage_chunk: Any = None
            try:
                response_stream = await self._provider.client.aio.models.generate_content_stream(
                    model=self.model_name,
                    contents=prompt,
                )
                async for chunk in response_stream:
                    if getattr(chunk, "usage_metadata", None) is not None:
                        last_usage_chunk = chunk
                    text_chunk = getattr(chunk, "text", None)
                    if text_chunk:
                        yield text_chunk
                return
            except Exception as exc:
                err_str = str(exc)
                is_transient = any(k in err_str for k in ("503", "429", "UNAVAILABLE", "ResourceExhausted"))
                if is_transient and attempt < max_retries - 1:
                    logger.warning(
                        "GeminiFlashLLMAdapter streaming transient error (attempt %d/%d): %s. Retrying in %.1fs...",
                        attempt + 1,
                        max_retries,
                        exc,
                        delay,
                    )
                    await asyncio.sleep(delay)
                    delay *= 2.0
                else:
                    logger.error("GeminiFlashLLMAdapter streaming failed: %s", exc)
                    raise
            finally:
                if last_usage_chunk is not None:
                    try:
                        from app.services.usage_tracker import record_sdk_response
                        record_sdk_response(last_usage_chunk, self.model_name)
                    except Exception:
                        pass
