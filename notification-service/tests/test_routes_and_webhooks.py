"""Tests for FastAPI routes: /health, /unsubscribe (GET & POST), and /webhooks/brevo."""

from __future__ import annotations

from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient

from app.api.routes import router
from app.core.security import generate_unsubscribe_token
from app.db.session import get_db_session


def _build_test_app(mock_db: AsyncMock) -> FastAPI:
    test_app = FastAPI()
    test_app.include_router(router)

    async def _override_db():
        yield mock_db

    test_app.dependency_overrides[get_db_session] = _override_db
    return test_app


@pytest.mark.asyncio
async def test_health_and_one_click_unsubscribe() -> None:
    mock_db = AsyncMock()
    mock_db.execute = AsyncMock()
    mock_db.commit = AsyncMock()
    test_app = _build_test_app(mock_db)

    user_id = uuid4()
    token = generate_unsubscribe_token(user_id, category="job_alerts")

    async with AsyncClient(transport=ASGITransport(app=test_app), base_url="http://test") as client:
        h = await client.get("/health")
        assert h.status_code == 200
        assert h.json()["provider"] == "resend"

        post_res = await client.post(f"/unsubscribe?token={token}")
        assert post_res.status_code == 200
        assert post_res.json()["status"] == "unsubscribed"
        assert post_res.json()["user_id"] == str(user_id)

        get_res = await client.get(f"/unsubscribe?token={token}")
        assert get_res.status_code == 200
        assert "Đã hủy đăng ký" in get_res.text


@pytest.mark.asyncio
async def test_brevo_webhook_marks_hard_bounce() -> None:
    mock_db = AsyncMock()
    mock_db.execute = AsyncMock()
    mock_db.commit = AsyncMock()
    test_app = _build_test_app(mock_db)

    async with AsyncClient(transport=ASGITransport(app=test_app), base_url="http://test") as client:
        resp = await client.post(
            "/webhooks/brevo",
            json=[
                {
                    "event": "hard_bounce",
                    "email": "invalid@example.com",
                    "message-id": "<msg-bad-1>",
                }
            ],
        )
    assert resp.status_code == 200
    assert resp.json()["processed"] == 1
    assert mock_db.execute.await_count == 2
    mock_db.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_resend_webhook_marks_bounced() -> None:
    mock_db = AsyncMock()
    mock_db.execute = AsyncMock()
    mock_db.commit = AsyncMock()
    test_app = _build_test_app(mock_db)

    async with AsyncClient(transport=ASGITransport(app=test_app), base_url="http://test") as client:
        resp = await client.post(
            "/webhooks/resend",
            json={
                "type": "email.bounced",
                "data": {
                    "email_id": "re_msg_bad_1",
                    "to": ["bounced@example.com"],
                },
            },
        )
    assert resp.status_code == 200
    assert resp.json()["processed"] == 1
    assert mock_db.execute.await_count == 2
    mock_db.commit.assert_awaited_once()
