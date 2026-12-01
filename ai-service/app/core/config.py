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
    app_name: str = "JobMatch AI API"
    app_env: str = "development"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"
    database_url: str = "postgresql+asyncpg://jobmatch:jobmatch@localhost:5433/jobmatch"
    ai_internal_key: str = "dev-internal-key-change-in-prod"
    java_core_url: str = "http://localhost:8180"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    gemini_cv_extraction_model: str = "gemini-3.6-flash"
    gemini_fallback_models: list[str] = [
        "gemini-3.1-flash-lite",
        "gemini-3.6-flash",
        "gemini-3.8-flash",
    ]
    gemini_max_retries: int = 3
    gemini_retry_delay: float = 1.5
    gemini_embedding_model: str = "gemini-embedding-001"
    gemini_timeout_seconds: float = 30.0
    jwt_secret_key: str = "default-secret-key-at-least-32-characters-long"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 14
    cors_origins: list[str] = []

    @field_validator("gemini_fallback_models", mode="before")
    @classmethod
    def parse_fallback_models(cls, v: Any) -> list[str]:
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

    # Kafka consumer settings
    kafka_bootstrap_servers: str = "localhost:9092"
    kafka_consumer_group_id: str = "ai-service-job-events"
    kafka_consumer_group_id_cv: str = "ai-service-cv-events"
    kafka_consumer_group_id_application: str = "ai-service-application-events"
    kafka_topic_job_events: str = "jobmatch.job-events"
    kafka_topic_cv_events: str = "jobmatch.cv-events"
    kafka_topic_application_events: str = "jobmatch.application-events"
    kafka_topic_ai_usage_events: str = "jobmatch.ai-usage-events"
    # Max candidates to scan for 2-way recommendation refresh after a job event (when enabled)
    kafka_reco_refresh_limit: int = 100

    # Storage settings (for uploaded CV PDFs)
    storage_local_dir: str = "./uploads"

    # Hybrid Recommendation Engine Settings
    # False (recommended in production): Skip real-time fan-out write.
    # On-demand HNSW queries serve live users, batch cron serves digests.
    enable_realtime_reco_refresh: bool = False
    enable_batch_reco_scheduler: bool = True
    batch_reco_cron_hour: int = 2
    batch_reco_cron_minute: int = 0
    batch_reco_timezone: str = "Asia/Ho_Chi_Minh"
    batch_reco_days_active: int = 30
    batch_reco_top_k: int = 100
    batch_reco_min_score: float = 0.55
    batch_reco_job_max_age_days: int = 60
    batch_reco_incremental_hours: int = 26
    batch_reco_candidate_batch_size: int = 200

    model_config = SettingsConfigDict(
        env_file=(str(_REPO_ROOT / ".env"), str(_SERVICE_ROOT / ".env")),
        env_ignore_empty=True,
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
