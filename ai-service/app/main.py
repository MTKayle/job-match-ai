from __future__ import annotations

import asyncio
import logging
import sys
from contextlib import asynccontextmanager
from typing import AsyncGenerator

from fastapi import FastAPI

# Configure application-wide logging so INFO logs from app.* print cleanly under uvicorn
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
    force=True,
)
logging.getLogger("app").setLevel(logging.INFO)

from app.api.internal.router import internal_router
from app.core.config import settings
from app.kafka.application_events_consumer import consume_application_events
from app.kafka.cv_events_consumer import consume_cv_events
from app.kafka.job_events_consumer import consume_job_events
from app.services.batch_scheduler import nightly_recommendation_scheduler_loop
from app.services.usage_tracker import start_usage_producer, stop_usage_producer

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Manage startup and graceful shutdown of background tasks."""
    # ── Startup ──────────────────────────────────────────────────────────────
    logger.info("JobMatch AI Service starting up…")
    await start_usage_producer()
    job_consumer_task = asyncio.create_task(consume_job_events(), name="kafka-job-events-consumer")
    cv_consumer_task = asyncio.create_task(consume_cv_events(), name="kafka-cv-events-consumer")
    app_consumer_task = asyncio.create_task(
        consume_application_events(), name="kafka-application-events-consumer"
    )
    reco_scheduler_task = asyncio.create_task(
        nightly_recommendation_scheduler_loop(), name="nightly-fastmatch-scheduler"
    )
    logger.info("Kafka job, cv, application consumers & nightly FastMatch scheduler started.")

    yield  # application is live — serve HTTP requests

    # ── Shutdown ─────────────────────────────────────────────────────────────
    logger.info("JobMatch AI Service shutting down — cancelling background tasks…")
    job_consumer_task.cancel()
    cv_consumer_task.cancel()
    app_consumer_task.cancel()
    reco_scheduler_task.cancel()
    await asyncio.gather(
        asyncio.shield(job_consumer_task),
        asyncio.shield(cv_consumer_task),
        asyncio.shield(app_consumer_task),
        asyncio.shield(reco_scheduler_task),
        return_exceptions=True,
    )
    await stop_usage_producer()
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
