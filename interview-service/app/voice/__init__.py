"""Voice subsystem for AI mock interview sessions."""

from app.voice.factory import ProviderFactory
from app.voice.providers.cascaded import CascadedVoiceProvider
from app.voice.providers.live_s2s import LiveS2SProvider

# Register default providers
ProviderFactory.register("LIVE_S2S", LiveS2SProvider)
ProviderFactory.register("CASCADED", CascadedVoiceProvider)
ProviderFactory.register("PIPELINE", CascadedVoiceProvider)
