"""FastAPI application entry point for JobMatch AI Interview Service."""

from __future__ import annotations

from contextlib import asynccontextmanager
import logging
import sys
from typing import AsyncGenerator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

# Configure application-wide logging to output INFO logs directly to stdout
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
    force=True,
)
logging.getLogger("app").setLevel(logging.INFO)

from app.api.internal.sessions import router as internal_router
from app.api.ws.interview_ws import router as ws_router
from app.core.config import settings
from app.services.usage_tracker import start_usage_runtime, stop_usage_runtime


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    await start_usage_runtime()
    try:
        yield
    finally:
        await stop_usage_runtime()


app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    description="Standalone AI Interview Service for JobMatch AI",
    lifespan=lifespan,
)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount Routers
app.include_router(internal_router, prefix="/internal", tags=["Internal"])
app.include_router(ws_router, prefix="/ws", tags=["WebSocket"])


@app.get("/health", tags=["Health"])
async def health_check() -> dict[str, str]:
    """Health check endpoint returning UP status."""
    return {"status": "UP"}


@app.get("/", tags=["Health"])
async def root() -> dict[str, str]:
    """Root endpoint providing service metadata."""
    return {"status": "UP", "service": settings.app_name}
