"""LLM adapters package."""

from app.voice.adapters.llm.base import LLMAdapter
from app.voice.adapters.llm.gemini_flash import GeminiFlashLLMAdapter

__all__ = ["LLMAdapter", "GeminiFlashLLMAdapter"]
