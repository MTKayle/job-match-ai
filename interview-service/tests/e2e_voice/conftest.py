"""Shared fixtures and database isolation for E2E Voice Interview tests."""

from __future__ import annotations

import os
from collections.abc import AsyncGenerator, Generator
from unittest.mock import AsyncMock, MagicMock, patch

# Configure test environment variables prior to application imports
os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite://")
os.environ.setdefault("AI_INTERNAL_KEY", "dev-internal-key-change-in-prod")
os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key-that-is-long-enough-for-security")

import pytest
import pytest_asyncio
from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.pool import StaticPool
from starlette.testclient import TestClient

import app.db.models  # Ensure all model tables are registered on Base
from app.core.config import settings
from app.db.base import Base
from app.db.session import get_db_session
from app.main import app
from tests.e2e_voice.helpers.opaque_client import OpaqueVoiceClient


@pytest_asyncio.fixture
async def e2e_db_engine() -> AsyncGenerator[AsyncEngine, None]:
    """Provide an isolated, in-memory SQLite async engine with foreign keys enabled."""
    engine = create_async_engine(
        "sqlite+aiosqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        echo=False,
    )
    async with engine.begin() as conn:
        await conn.execute(text("PRAGMA foreign_keys = ON;"))
        await conn.run_sync(Base.metadata.create_all)

    yield engine

    await engine.dispose()


@pytest.fixture
def e2e_session_factory(e2e_db_engine: AsyncEngine) -> async_sessionmaker[AsyncSession]:
    """Provide a sessionmaker factory bound to the in-memory test database."""
    return async_sessionmaker(
        e2e_db_engine,
        expire_on_commit=False,
        class_=AsyncSession,
    )


@pytest_asyncio.fixture
async def e2e_db_session(
    e2e_session_factory: async_sessionmaker[AsyncSession],
) -> AsyncGenerator[AsyncSession, None]:
    """Provide an async session for direct DB operations within tests."""
    async with e2e_session_factory() as session:
        yield session


@pytest.fixture
def mock_gemini_live() -> MagicMock:
    """Provide a default mock GeminiLiveSession context manager for offline testing."""
    mock_live = MagicMock()
    mock_live.__aenter__ = AsyncMock(return_value=mock_live)
    mock_live.__aexit__ = AsyncMock(return_value=False)
    mock_live.send_audio = AsyncMock()
    mock_live.send_audio_stream_end = AsyncMock()
    mock_live.send_text = AsyncMock()
    mock_live.send_client_content = AsyncMock()
    mock_live.send_turn_complete = AsyncMock()

    async def _empty_receive():
        return
        yield

    mock_live.receive = _empty_receive
    return mock_live


@pytest.fixture
def e2e_client(
    e2e_db_engine: AsyncEngine,
    e2e_session_factory: async_sessionmaker[AsyncSession],
    mock_gemini_live: MagicMock,
) -> Generator[TestClient, None, None]:
    """FastAPI TestClient with multi-module SessionLocal patching and DB override."""
    async def _override_get_db_session() -> AsyncGenerator[AsyncSession, None]:
        async with e2e_session_factory() as session:
            yield session

    app.dependency_overrides[get_db_session] = _override_get_db_session

    with (
        patch("app.db.session.SessionLocal", e2e_session_factory),
        patch("app.ai.turn_manager.SessionLocal", e2e_session_factory),
        patch("app.ai.evaluator.SessionLocal", e2e_session_factory),
        patch("app.api.ws.interview_ws.GeminiLiveSession", return_value=mock_gemini_live),
        TestClient(app, raise_server_exceptions=False) as client,
    ):
        yield client

    app.dependency_overrides.clear()


@pytest.fixture
def opaque_voice_client(
    e2e_client: TestClient,
    e2e_session_factory: async_sessionmaker[AsyncSession],
) -> OpaqueVoiceClient:
    """Fixture providing an OpaqueVoiceClient bound to the test client and database."""
    return OpaqueVoiceClient(
        client=e2e_client,
        session_factory=e2e_session_factory,
        internal_key=settings.ai_internal_key,
    )
