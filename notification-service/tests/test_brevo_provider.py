"""Tests for BrevoEmailProvider HTTP behavior, headers, error classification & dry-run."""

from __future__ import annotations

import json
import pytest
import httpx

from app.providers.base import EmailDeliveryError, EmailMessage
from app.providers.brevo_provider import BrevoEmailProvider


@pytest.mark.asyncio
async def test_brevo_provider_sends_expected_payload_and_headers() -> None:
    captured = {}

    def _handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["api_key"] = request.headers.get("api-key")
        captured["body"] = json.loads(request.content.decode("utf-8"))
        return httpx.Response(201, json={"messageId": "<brevo-msg-123@relay>"})

    client = httpx.AsyncClient(transport=httpx.MockTransport(_handler))
    provider = BrevoEmailProvider(
        api_key="xkeysib-test-123",
        from_email="noreply@jobmatch.vn",
        from_name="JobMatch AI",
        dry_run=False,
        client=client,
    )

    res = await provider.send(
        EmailMessage(
            to_email="alice@example.com",
            to_name="Alice",
            subject="Test Alert",
            html_body="<p>Hello</p>",
            unsubscribe_url="https://notif.jobmatch.vn/unsubscribe?token=abc",
            tags=["job-alert"],
        )
    )
    await client.aclose()

    assert res.provider == "brevo"
    assert res.message_id == "<brevo-msg-123@relay>"
    assert captured["api_key"] == "xkeysib-test-123"
    assert captured["body"]["sender"]["email"] == "noreply@jobmatch.vn"
    assert captured["body"]["to"][0]["email"] == "alice@example.com"
    assert captured["body"]["headers"]["List-Unsubscribe"] == "<https://notif.jobmatch.vn/unsubscribe?token=abc>"
    assert captured["body"]["headers"]["List-Unsubscribe-Post"] == "List-Unsubscribe=One-Click"


@pytest.mark.asyncio
async def test_brevo_provider_classifies_429_as_transient_and_400_as_permanent() -> None:
    def _handler_429(_: httpx.Request) -> httpx.Response:
        return httpx.Response(429, text="rate limit")

    client_429 = httpx.AsyncClient(transport=httpx.MockTransport(_handler_429))
    provider_429 = BrevoEmailProvider(api_key="k", dry_run=False, client=client_429)
    with pytest.raises(EmailDeliveryError) as exc_429:
        await provider_429.send(EmailMessage(to_email="a@b.com", to_name="A", subject="S", html_body="<p>x</p>"))
    assert exc_429.value.is_transient is True
    await client_429.aclose()

    def _handler_400(_: httpx.Request) -> httpx.Response:
        return httpx.Response(400, text="bad email")

    client_400 = httpx.AsyncClient(transport=httpx.MockTransport(_handler_400))
    provider_400 = BrevoEmailProvider(api_key="k", dry_run=False, client=client_400)
    with pytest.raises(EmailDeliveryError) as exc_400:
        await provider_400.send(EmailMessage(to_email="bad", to_name="A", subject="S", html_body="<p>x</p>"))
    assert exc_400.value.is_transient is False
    await client_400.aclose()


@pytest.mark.asyncio
async def test_brevo_provider_dry_run_skips_http() -> None:
    provider = BrevoEmailProvider(api_key="", dry_run=True)
    res = await provider.send(EmailMessage(to_email="a@b.com", to_name="A", subject="S", html_body="<p>x</p>"))
    assert res.provider == "brevo-dryrun"
    assert res.message_id.startswith("dryrun-")
    await provider.close()
