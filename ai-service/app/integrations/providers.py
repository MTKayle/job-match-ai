from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import Mapping


class AIProvider(ABC):
    """Contract for AI integrations (Gemini, embeddings, structured parsing)."""

    @abstractmethod
    async def generate(self, prompt: str, *, metadata: Mapping[str, object] | None = None) -> str:
        """Generate free-form text response from the model."""
        raise NotImplementedError

    async def generate_text(self, prompt: str, *, metadata: Mapping[str, object] | None = None) -> str:
        """Convenience alias for generate() for text-generation callers."""
        return await self.generate(prompt, metadata=metadata)

    @abstractmethod
    async def generate_structured(
        self,
        prompt: str,
        schema: type,
        *,
        metadata: Mapping[str, object] | None = None,
    ) -> object:
        """Generate a structured response adhering to a given schema (e.g. Pydantic model)."""
        raise NotImplementedError

    @abstractmethod
    async def generate_embedding(
        self,
        text: str,
        *,
        task_type: str | None = None,
    ) -> list[float]:
        """Generate a vector embedding (768 dimensions) for the given input text."""
        raise NotImplementedError


class StorageProvider(ABC):
    """Contract for CV object storage. Database stores only the resulting object key."""

    @abstractmethod
    async def put(self, object_key: str, content: bytes, content_type: str) -> None:
        raise NotImplementedError

    @abstractmethod
    async def delete(self, object_key: str) -> None:
        raise NotImplementedError
