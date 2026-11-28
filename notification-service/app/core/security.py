"""Stateless HMAC-SHA256 unsubscribe tokens & internal auth verification."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time
from uuid import UUID

from fastapi import Header, HTTPException, status

from app.core.config import settings


def generate_unsubscribe_token(
    user_id: UUID | str,
    category: str = "job_alerts",
    ttl_seconds: int = 60 * 60 * 24 * 90,
) -> str:
    """Create a URL-safe HMAC-SHA256 signed unsubscribe token (no DB token storage needed)."""
    payload = {
        "uid": str(user_id),
        "cat": category,
        "exp": int(time.time()) + ttl_seconds,
    }
    raw = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    b64_payload = base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")
    sig = hmac.new(
        settings.unsubscribe_hmac_secret.encode("utf-8"),
        b64_payload.encode("ascii"),
        hashlib.sha256,
    ).hexdigest()
    return f"{b64_payload}.{sig}"


def verify_unsubscribe_token(token: str) -> tuple[UUID, str]:
    """Verify HMAC signature and expiry; returns ``(user_id, category)`` or raises HTTP 400."""
    try:
        b64_payload, sig = token.split(".", 1)
        expected_sig = hmac.new(
            settings.unsubscribe_hmac_secret.encode("utf-8"),
            b64_payload.encode("ascii"),
            hashlib.sha256,
        ).hexdigest()
        if not hmac.compare_digest(sig, expected_sig):
            raise ValueError("Invalid signature")

        padded = b64_payload + "=" * (-len(b64_payload) % 4)
        data = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
        if int(data.get("exp", 0)) < int(time.time()):
            raise ValueError("Token expired")
        return UUID(str(data["uid"])), str(data.get("cat", "job_alerts"))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid or expired unsubscribe token: {exc}",
        ) from exc


def require_internal_key(x_internal_key: str | None = Header(default=None, alias="X-Internal-Key")) -> None:
    if not x_internal_key or not hmac.compare_digest(x_internal_key, settings.ai_internal_key):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid internal key")
