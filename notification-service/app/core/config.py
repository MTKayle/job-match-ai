from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

_SERVICE_ROOT = Path(__file__).resolve().parents[2]
_REPO_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    app_name: str = "JobMatch Notification Service"
    app_env: str = "development"
    debug: bool = False

    # Shared PostgreSQL database
    database_url: str = "postgresql+asyncpg://jobmatch:jobmatch@localhost:5433/jobmatch"
    redis_url: str = "redis://localhost:6379/0"

    # Public URLs & internal security
    frontend_base_url: str = "http://localhost:3000"
    notification_public_base_url: str = "http://localhost:8203"
    ai_internal_key: str = "dev-internal-key-change-in-prod"
    unsubscribe_hmac_secret: str = "dev-unsubscribe-hmac-secret-change-in-prod"

    # Kafka
    kafka_bootstrap_servers: str = "localhost:9092"
    kafka_topic_application_events: str = "jobmatch.application-events"
    kafka_topic_notification_events: str = "jobmatch.notification-events"
    kafka_topic_notification_retry: str = "jobmatch.notification-events.retry"
    kafka_topic_notification_dlt: str = "jobmatch.notification-events.DLT"
    kafka_consumer_group_application: str = "notification-service-application-events"
    kafka_consumer_group_digest: str = "notification-service-digest-events"
    kafka_consumer_group_retry: str = "notification-service-retry-events"
    max_retry_attempts: int = 3
    retry_delay_seconds: float = 10.0

    # Mail Provider (default: Resend REST API)
    mail_provider: str = "resend"  # "resend" | "brevo" | "smtp"
    mail_dry_run: bool = False
    mail_from_email: str = "onboarding@resend.dev"
    mail_from_name: str = "JobMatch AI"
    mail_rate_limit_per_second: float = 10.0

    # Resend settings (primary)
    resend_api_key: str = ""
    resend_api_url: str = "https://api.resend.com/emails"
    resend_webhook_secret: str = ""

    # Brevo settings (optional fallback)
    brevo_api_key: str = ""
    brevo_api_url: str = "https://api.brevo.com/v3/smtp/email"
    brevo_webhook_token: str = ""

    # Optional SMTP fallback (e.g. Mailpit local testing)
    smtp_host: str = "localhost"
    smtp_port: int = 1025
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_use_tls: bool = False

    # 08:00 AM Digest Scheduler
    enable_digest_scheduler: bool = True
    digest_cron_hour: int = 8
    digest_cron_minute: int = 0
    digest_timezone: str = "Asia/Ho_Chi_Minh"
    digest_top_jobs_per_email: int = 5
    digest_cooldown_days: int = 14
    digest_chunk_size: int = 500
    digest_min_score: float = 0.60

    model_config = SettingsConfigDict(
        env_file=(str(_REPO_ROOT / ".env"), str(_SERVICE_ROOT / ".env")),
        env_ignore_empty=True,
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
