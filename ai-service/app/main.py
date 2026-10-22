from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager
from typing import AsyncGenerator

from fastapi import FastAPI

from app.api.internal.router import internal_router
from app.core.config import settings
from app.kafka.application_events_consumer import consume_application_events
from app.kafka.cv_events_consumer import consume_cv_events
from app.kafka.job_events_consumer import consume_job_events

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Manage startup and graceful shutdown of background tasks."""
    # ── Startup ──────────────────────────────────────────────────────────────
    logger.info("JobMatch AI Service starting up…")
    job_consumer_task = asyncio.create_task(consume_job_events(), name="kafka-job-events-consumer")
    cv_consumer_task = asyncio.create_task(consume_cv_events(), name="kafka-cv-events-consumer")
    app_consumer_task = asyncio.create_task(
        consume_application_events(), name="kafka-application-events-consumer"
    )
    logger.info("Kafka job, cv & application consumers started as background tasks.")

    yield  # application is live — serve HTTP requests

    # ── Shutdown ─────────────────────────────────────────────────────────────
    logger.info("JobMatch AI Service shutting down — cancelling Kafka consumers…")
    job_consumer_task.cancel()
    cv_consumer_task.cancel()
    app_consumer_task.cancel()
    await asyncio.gather(
        asyncio.shield(job_consumer_task),
        asyncio.shield(cv_consumer_task),
        asyncio.shield(app_consumer_task),
        return_exceptions=True,
    )
    logger.info("Kafka consumers stopped. Shutdown complete.")


app = FastAPI(
    title="JobMatch AI — AI Service",
    version="0.1.0",
    debug=settings.debug,
    lifespan=lifespan,
)
app.include_router(internal_router)
app.include_router(internal_router, prefix="/api/v1")


@app.get("/health", tags=["health"])
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "jobmatch-ai-service"}
