from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import Mapping


class AIProvider(ABC):
    """Contract for future AI integrations; no vendor is selected in v1."""

    @abstractmethod
    async def generate(self, prompt: str, *, metadata: Mapping[str, object] | None = None) -> str:
        raise NotImplementedError


class StorageProvider(ABC):
    """Contract for CV object storage. Database stores only the resulting object key."""

    @abstractmethod
    async def put(self, object_key: str, content: bytes, content_type: str) -> None:
        raise NotImplementedError

    @abstractmethod
    async def delete(self, object_key: str) -> None:
        raise NotImplementedError
