"""Tests for ResendEmailProvider HTTP behavior, headers, tags, error classification & factory default."""

from __future__ import annotations

import json

import httpx
import pytest

from app.main import _build_provider
from app.providers.base import EmailDeliveryError, EmailMessage
from app.providers.brevo_provider import BrevoEmailProvider
from app.providers.resend_provider import ResendEmailProvider
from app.providers.smtp_provider import SmtpEmailProvider


@pytest.mark.asyncio
async def test_resend_provider_sends_expected_payload_and_headers() -> None:
    captured = {}

    def _handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["authorization"] = request.headers.get("authorization")
        captured["body"] = json.loads(request.content.decode("utf-8"))
        return httpx.Response(200, json={"id": "re_msg_56761188"})

    client = httpx.AsyncClient(transport=httpx.MockTransport(_handler))
    provider = ResendEmailProvider(
        api_key="re_test_123",
        from_email="onboarding@resend.dev",
        from_name="JobMatch AI",
        dry_run=False,
        client=client,
    )

    res = await provider.send(
        EmailMessage(
            to_email="alice@example.com",
            to_name="Alice",
            subject="Password Reset",
            html_body="<p>123456</p>",
            text_body="123456",
            unsubscribe_url="https://notif.jobmatch.vn/unsubscribe?token=abc",
            tags=["auth", "password-reset:otp"],
        )
    )
    await client.aclose()

    assert res.provider == "resend"
    assert res.message_id == "re_msg_56761188"
    assert captured["url"] == "https://api.resend.com/emails"
    assert captured["authorization"] == "Bearer re_test_123"
    assert captured["body"]["from"] == "JobMatch AI <onboarding@resend.dev>"
    assert captured["body"]["to"] == ["alice@example.com"]
    assert captured["body"]["html"] == "<p>123456</p>"
    assert captured["body"]["text"] == "123456"
    assert captured["body"]["headers"]["List-Unsubscribe"] == "<https://notif.jobmatch.vn/unsubscribe?token=abc>"
    assert captured["body"]["headers"]["List-Unsubscribe-Post"] == "List-Unsubscribe=One-Click"
    assert captured["body"]["tags"] == [
        {"name": "tag_0", "value": "auth"},
        {"name": "tag_1", "value": "password-reset_otp"},
    ]


@pytest.mark.asyncio
async def test_resend_provider_classifies_429_as_transient_and_403_as_permanent() -> None:
    def _handler_429(_: httpx.Request) -> httpx.Response:
        return httpx.Response(429, text="rate limit")

    client_429 = httpx.AsyncClient(transport=httpx.MockTransport(_handler_429))
    provider_429 = ResendEmailProvider(api_key="re_k", dry_run=False, client=client_429)
    with pytest.raises(EmailDeliveryError) as exc_429:
        await provider_429.send(EmailMessage(to_email="a@b.com", to_name="A", subject="S", html_body="<p>x</p>"))
    assert exc_429.value.is_transient is True
    await client_429.aclose()

    def _handler_403(_: httpx.Request) -> httpx.Response:
        return httpx.Response(403, text="domain not verified")

    client_403 = httpx.AsyncClient(transport=httpx.MockTransport(_handler_403))
    provider_403 = ResendEmailProvider(api_key="re_k", dry_run=False, client=client_403)
    with pytest.raises(EmailDeliveryError) as exc_403:
        await provider_403.send(EmailMessage(to_email="a@b.com", to_name="A", subject="S", html_body="<p>x</p>"))
    assert exc_403.value.is_transient is False
    await client_403.aclose()


@pytest.mark.asyncio
async def test_resend_provider_dry_run_and_missing_key() -> None:
    dry_provider = ResendEmailProvider(api_key="", dry_run=True)
    res = await dry_provider.send(EmailMessage(to_email="a@b.com", to_name="A", subject="S", html_body="<p>x</p>"))
    assert res.provider == "resend-dryrun"
    assert res.message_id.startswith("dryrun-")
    await dry_provider.close()

    missing_key_provider = ResendEmailProvider(api_key="", dry_run=False)
    with pytest.raises(EmailDeliveryError) as exc:
        await missing_key_provider.send(EmailMessage(to_email="a@b.com", to_name="A", subject="S", html_body="<p>x</p>"))
    assert exc.value.is_transient is False
    assert exc.value.status_code == 401
    await missing_key_provider.close()


def test_build_provider_defaults_to_resend_and_supports_fallbacks(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.main.settings.mail_provider", "resend")
    assert isinstance(_build_provider(), ResendEmailProvider)

    monkeypatch.setattr("app.main.settings.mail_provider", "brevo")
    assert isinstance(_build_provider(), BrevoEmailProvider)

    monkeypatch.setattr("app.main.settings.mail_provider", "smtp")
    assert isinstance(_build_provider(), SmtpEmailProvider)
