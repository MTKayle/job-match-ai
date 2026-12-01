from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_SERVICE_ROOT = Path(__file__).resolve().parents[2]
_REPO_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    app_name: str = "JobMatch AI Interview Service"
    app_env: str = "development"
    debug: bool = False
    host: str = "0.0.0.0"
    port: int = 8202

    # Database URL format:
    # postgresql+asyncpg://${POSTGRES_USER}:${POSTGRES_PASSWORD}@${POSTGRES_HOST}:${POSTGRES_PORT}/jobmatch_interview
    # Default local URL points to port 5433 (host mapped port for PostgreSQL container)
    database_url: str = (
        "postgresql+asyncpg://jobmatch:jobmatch@localhost:5433/jobmatch_interview"
    )

    # Internal Authentication Header (X-Internal-Key)
    ai_internal_key: str = "dev-internal-key-change-in-prod"
    session_token_ttl_seconds: int = 3600

    # JWT Authentication
    jwt_secret_key: str = "default-secret-key-at-least-32-characters-jobmatch"
    jwt_algorithm: str = "HS256"

    # Gemini API Settings
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    gemini_fallback_models: list[str] | str = [
        "gemini-3.6-flash",
        "gemini-3.8-flash",
        "gemini-3.1-flash-lite",
    ]
    gemini_max_retries: int = 3
    gemini_retry_delay: float = 1.5
    gemini_live_model: str = "gemini-3.8-live"
    gemini_embedding_model: str = "gemini-embedding-001"
    gemini_timeout_seconds: float = 30.0

    @field_validator("gemini_fallback_models", "cors_origins", mode="before")
    @classmethod
    def parse_str_list(cls, v: Any) -> list[str]:
        if isinstance(v, str):
            v = v.strip()
            if not v:
                return []
            if v.startswith("[") and v.endswith("]"):
                try:
                    return json.loads(v)
                except Exception:
                    pass
            return [item.strip() for item in v.split(",") if item.strip()]
        return v or []

    # Cascaded Voice Provider STT Settings
    gemini_stt_model: str = "gemini-3.5-transcribe-live"
    gemini_stt_mode: str = "verbatim"
    gemini_stt_language: str = "vi"

    # Voice Provider Settings
    default_voice_provider: str = "LIVE_S2S"
    vieneu_tts_base_url: str = "http://127.0.0.1:8000"
    vieneu_tts_voice: str = "Mai Anh"
    vieneu_tts_timeout_seconds: float = 45.0
    # One int8 ONNX stream is faster and more stable on the local CPU. Parallel
    # sentence synthesis starves the first stream and causes audible underruns.
    vieneu_tts_max_concurrency: int = 1

    # Java Core Backend Callback
    core_backend_url: str = "http://localhost:8180"

    # Redis + Kafka AI Usage Telemetry & Recovery
    redis_url: str = "redis://localhost:6379/0"
    kafka_bootstrap_servers: str = "localhost:9092"
    kafka_topic_ai_usage_events: str = "jobmatch.ai-usage-events"
    usage_alive_ttl_seconds: int = 90
    usage_idle_timeout_seconds: int = 1200
    usage_recovery_interval_seconds: int = 300

    # CORS
    cors_origins: list[str] | str = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
        "http://localhost:8080",
        "http://localhost:8202",
        "http://127.0.0.1:8202",
    ]

    model_config = SettingsConfigDict(
        env_file=(str(_REPO_ROOT / ".env"), str(_SERVICE_ROOT / ".env")),
        env_ignore_empty=True,
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
