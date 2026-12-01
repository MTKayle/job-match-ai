"""Large Language Model (LLM) Adapter Base Interface."""

from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import AsyncIterator
from typing import Any, TypeVar

from pydantic import BaseModel

T = TypeVar("T", bound=BaseModel)


class LLMAdapter(ABC):
    """Abstract contract for Large Language Model adapters."""

    model_name: str

    @abstractmethod
    async def generate(self, prompt: str) -> str:
        """Generate a complete text response."""

    @abstractmethod
    async def generate_streaming(self, prompt: str) -> AsyncIterator[str]:
        """Yield text tokens as they are streamed."""

    @abstractmethod
    async def generate_structured(self, prompt: str, schema: type[Any]) -> Any:
        """Generate structured output adhering to a schema."""
