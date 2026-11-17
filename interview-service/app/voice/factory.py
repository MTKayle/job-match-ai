"""ProviderFactory for dynamic registration and instantiation of Voice Providers."""

from __future__ import annotations

import logging
from typing import Any, ClassVar

from app.voice.base import VoiceProvider

logger = logging.getLogger(__name__)


class ProviderFactory:
    """Registry and factory for voice providers (LIVE_S2S, CASCADED)."""

    _registry: ClassVar[dict[str, type[VoiceProvider]]] = {}

    @classmethod
    def register(cls, name: str, provider_cls: type[VoiceProvider]) -> None:
        """Register a VoiceProvider implementation."""
        if not name or not isinstance(name, str) or not name.strip():
            raise ValueError("Provider name must be a non-empty string.")
        if not isinstance(provider_cls, type) or not issubclass(provider_cls, VoiceProvider):
            raise TypeError(f"Provider class {provider_cls} must subclass VoiceProvider.")

        normalized_name = name.strip().upper()
        cls._registry[normalized_name] = provider_cls
        logger.info("Registered VoiceProvider: %s -> %s", normalized_name, provider_cls.__name__)

    @classmethod
    def unregister(cls, name: str) -> None:
        """Unregister a provider by name (primarily for testing)."""
        normalized_name = name.strip().upper()
        cls._registry.pop(normalized_name, None)

    @classmethod
    def clear_registry(cls) -> None:
        """Clear all registered providers (primarily for testing)."""
        cls._registry.clear()

    @classmethod
    def list_providers(cls) -> list[str]:
        """Return list of all registered provider names."""
        cls._ensure_defaults_registered()
        return sorted(cls._registry.keys())

    @classmethod
    def get_provider(cls, name: str, **kwargs: Any) -> VoiceProvider:
        """Instantiate and return the requested VoiceProvider."""
        cls._ensure_defaults_registered()

        if not name or not isinstance(name, str) or not name.strip():
            raise ValueError(
                f"Invalid provider name: {name!r}. Available providers: {cls.list_providers()}"
            )

        normalized_name = name.strip().upper()
        provider_cls = cls._registry.get(normalized_name)

        if provider_cls is None:
            available = cls.list_providers()
            raise ValueError(
                f"Unknown voice provider: '{name}'. Available providers: {available}"
            )

        return provider_cls(**kwargs)

    @classmethod
    def create_provider(cls, name: str, **kwargs: Any) -> VoiceProvider:
        """Alias for get_provider."""
        return cls.get_provider(name, **kwargs)

    @classmethod
    def _ensure_defaults_registered(cls) -> None:
        """Lazily register built-in providers to avoid circular imports."""
        if "LIVE_S2S" not in cls._registry:
            try:
                from app.voice.providers.live_s2s import LiveS2SProvider
                cls._registry["LIVE_S2S"] = LiveS2SProvider
            except ImportError:
                pass

        if "CASCADED" not in cls._registry or "PIPELINE" not in cls._registry:
            try:
                from app.voice.providers.cascaded import CascadedVoiceProvider
                cls._registry["CASCADED"] = CascadedVoiceProvider
                cls._registry["PIPELINE"] = CascadedVoiceProvider
            except ImportError:
                pass
