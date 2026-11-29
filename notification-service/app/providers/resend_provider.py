"""Resend Transactional Email REST API provider (default primary provider)."""

from __future__ import annotations

import logging
import re
import uuid

import httpx

from app.core.config import settings
from app.providers.base import EmailDeliveryError, EmailMessage, EmailSendResult

logger = logging.getLogger(__name__)
_TAG_SAFE_RE = re.compile(r"[^a-zA-Z0-9_-]")


class ResendEmailProvider:
    """Async Resend HTTP API email sender over HTTPS (port 443)."""

    def __init__(
        self,
        *,
        api_key: str | None = None,
        api_url: str | None = None,
        from_email: str | None = None,
        from_name: str | None = None,
        dry_run: bool | None = None,
        client: httpx.AsyncClient | None = None,
    ) -> None:
        self._api_key = (api_key if api_key is not None else settings.resend_api_key).strip()
        self._api_url = (api_url or settings.resend_api_url).strip()
        self._from_email = (from_email or settings.mail_from_email).strip()
        self._from_name = (from_name or settings.mail_from_name).strip()
        self._dry_run = settings.mail_dry_run if dry_run is None else dry_run
        self._owns_client = client is None
        self._client = client or httpx.AsyncClient(
            timeout=httpx.Timeout(connect=3.0, read=10.0, write=5.0, pool=5.0),
            limits=httpx.Limits(max_connections=20, max_keepalive_connections=10),
        )

    async def send(self, msg: EmailMessage) -> EmailSendResult:
        if self._dry_run:
            fake_id = f"dryrun-{uuid.uuid4().hex[:12]}"
            logger.info("[Resend DRY-RUN] Would send '%s' -> %s (id=%s)", msg.subject, msg.to_email, fake_id)
            return EmailSendResult(provider="resend-dryrun", message_id=fake_id)

        if not self._api_key:
            raise EmailDeliveryError(
                "RESEND_API_KEY is not configured",
                is_transient=False,
                status_code=401,
            )

        headers_payload = dict(msg.headers or {})
        if msg.unsubscribe_url:
            headers_payload.setdefault("List-Unsubscribe", f"<{msg.unsubscribe_url}>")
            headers_payload.setdefault("List-Unsubscribe-Post", "List-Unsubscribe=One-Click")

        sender = f"{self._from_name} <{self._from_email}>" if self._from_name else self._from_email
        body: dict[str, object] = {
            "from": sender,
            "to": [msg.to_email],
            "subject": msg.subject,
            "html": msg.html_body,
        }
        if msg.text_body:
            body["text"] = msg.text_body
        if headers_payload:
            body["headers"] = headers_payload
        if msg.tags:
            body["tags"] = [
                {"name": f"tag_{idx}", "value": _TAG_SAFE_RE.sub("_", str(tag))[:256] or "tag"}
                for idx, tag in enumerate(msg.tags[:5])
            ]

        try:
            resp = await self._client.post(
                self._api_url,
                headers={
                    "Authorization": f"Bearer {self._api_key}",
                    "Accept": "application/json",
                    "Content-Type": "application/json",
                },
                json=body,
            )
        except httpx.TimeoutException as exc:
            raise EmailDeliveryError(f"Resend request timed out: {exc}", is_transient=True) from exc
        except httpx.RequestError as exc:
            raise EmailDeliveryError(f"Resend network error: {exc}", is_transient=True) from exc

        if 200 <= resp.status_code < 300:
            data = {}
            try:
                data = resp.json()
            except Exception:
                pass
            msg_id = str(data.get("id") or f"resend-{uuid.uuid4().hex[:12]}")
            return EmailSendResult(provider="resend", message_id=msg_id)

        # Rate limits (429) or 5xx server failures are transient and safe to retry via Kafka retry topic
        is_transient = resp.status_code == 429 or resp.status_code >= 500
        raise EmailDeliveryError(
            f"Resend API error HTTP {resp.status_code}: {resp.text[:300]}",
            is_transient=is_transient,
            status_code=resp.status_code,
        )

    async def close(self) -> None:
        if self._owns_client:
            await self._client.aclose()
