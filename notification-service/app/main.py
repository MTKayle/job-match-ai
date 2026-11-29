from __future__ import annotations

import asyncio
import logging
import sys
from contextlib import asynccontextmanager
from typing import AsyncGenerator

from aiokafka import AIOKafkaProducer
from fastapi import FastAPI

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
    force=True,
)

from app.api.routes import router
from app.core.config import settings
from app.core.rate_limiter import AsyncTokenBucket
from app.kafka.consumers import (
    consume_application_events_loop,
    consume_digest_events_loop,
    consume_retry_events_loop,
)
from app.providers.base import EmailProvider
from app.providers.brevo_provider import BrevoEmailProvider
from app.providers.resend_provider import ResendEmailProvider
from app.providers.smtp_provider import SmtpEmailProvider
from app.services.digest_scheduler import morning_digest_scheduler_loop

logger = logging.getLogger(__name__)


def _build_provider() -> EmailProvider:
    provider_name = settings.mail_provider.strip().lower()
    if provider_name == "smtp":
        logger.info("Using SMTP EmailProvider (%s:%d)", settings.smtp_host, settings.smtp_port)
        return SmtpEmailProvider()
    if provider_name == "brevo":
        logger.info("Using Brevo REST API v3 EmailProvider (dry_run=%s)", settings.mail_dry_run)
        return BrevoEmailProvider()
    logger.info("Using Resend REST API EmailProvider (dry_run=%s)", settings.mail_dry_run)
    return ResendEmailProvider()


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    provider = _build_provider()
    rate_limiter = AsyncTokenBucket(settings.mail_rate_limit_per_second)
    producer: AIOKafkaProducer | None = None

    try:
        producer = AIOKafkaProducer(bootstrap_servers=settings.kafka_bootstrap_servers)
        await producer.start()
        app.state.kafka_producer = producer
    except Exception as exc:
        logger.warning("Kafka producer unavailable on startup (%s) — retry/digest disabled until reconnect.", exc)
        producer = None
        app.state.kafka_producer = None

    tasks = [
        asyncio.create_task(
            consume_application_events_loop(provider, rate_limiter, producer),
            name="notif-application-events",
        ),
        asyncio.create_task(
            consume_digest_events_loop(provider, rate_limiter, producer),
            name="notif-digest-events",
        ),
        asyncio.create_task(
            consume_retry_events_loop(provider, rate_limiter, producer),
            name="notif-retry-events",
        ),
    ]
    if producer is not None:
        tasks.append(
            asyncio.create_task(
                morning_digest_scheduler_loop(producer),
                name="notif-morning-digest-scheduler",
            )
        )

    yield

    for task in tasks:
        task.cancel()
    await asyncio.gather(*(asyncio.shield(t) for t in tasks), return_exceptions=True)

    if producer is not None:
        try:
            await producer.stop()
        except Exception:
            pass
    await provider.close()


app = FastAPI(
    title="JobMatch AI — Notification Service",
    version="0.1.0",
    debug=settings.debug,
    lifespan=lifespan,
)
app.include_router(router)
