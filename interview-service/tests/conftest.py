"""Pytest test configuration and shared fixtures for Interview Service."""

from __future__ import annotations

import os
from collections.abc import AsyncGenerator, Callable, Generator
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

# Set test environment defaults prior to importing application modules
os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite://")
os.environ.setdefault("AI_INTERNAL_KEY", "dev-internal-key-change-in-prod")
os.environ.setdefault(
    "JWT_SECRET_KEY", "test-secret-key-that-is-long-enough-for-security"
)
os.environ.setdefault("REDIS_URL", "disabled")
os.environ.setdefault("KAFKA_BOOTSTRAP_SERVERS", "disabled")

import app.db.models
import jwt
import pytest
import pytest_asyncio
from app.core.config import settings
from app.db.base import Base
from app.db.session import get_db_session
from app.main import app
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool


@pytest_asyncio.fixture
async def db_engine():
    """Create an isolated, in-memory SQLite async engine with foreign keys enabled."""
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


@pytest_asyncio.fixture
async def db_session(db_engine) -> AsyncGenerator[AsyncSession, None]:
    """Provide an async SQLAlchemy session bound to the in-memory test database."""
    session_factory = async_sessionmaker(
        db_engine,
        expire_on_commit=False,
        class_=AsyncSession,
    )
    async with session_factory() as session:
        yield session


@pytest.fixture
def client(db_engine) -> Generator[TestClient, None, None]:
    """Provide a FastAPI TestClient with database session dependency overridden."""
    session_factory = async_sessionmaker(
        db_engine,
        expire_on_commit=False,
        class_=AsyncSession,
    )

    async def _override_get_db_session() -> AsyncGenerator[AsyncSession, None]:
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db_session] = _override_get_db_session
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def internal_headers() -> dict[str, str]:
    """Headers containing the valid internal microservice key."""
    return {"X-Internal-Key": settings.ai_internal_key}


@pytest.fixture
def create_candidate_jwt() -> Callable[[UUID], str]:
    """Factory fixture to create signed JWT tokens for a given candidate ID."""

    def _create_token(
        candidate_id: UUID,
        expires_delta: timedelta = timedelta(hours=1),
        extra_claims: dict[str, Any] | None = None,
    ) -> str:
        payload: dict[str, Any] = {
            "sub": str(candidate_id),
            "candidateId": str(candidate_id),
            "role": "ROLE_CANDIDATE",
            "iat": datetime.now(UTC),
            "exp": datetime.now(UTC) + expires_delta,
        }
        if extra_claims:
            payload.update(extra_claims)
        return jwt.encode(
            payload,
            settings.jwt_secret_key,
            algorithm=settings.jwt_algorithm,
        )

    return _create_token


@pytest.fixture
def candidate_headers(
    create_candidate_jwt: Callable[[UUID], str],
) -> Callable[[UUID], dict[str, str]]:
    """Factory fixture returning Authorization headers for a candidate."""

    def _headers(candidate_id: UUID) -> dict[str, str]:
        token = create_candidate_jwt(candidate_id)
        return {"Authorization": f"Bearer {token}"}

    return _headers
