from __future__ import annotations

import secrets

from fastapi import Header, HTTPException, status

from app.core.config import settings


async def verify_internal_key(
    x_internal_key: str | None = Header(None, alias="X-Internal-Key"),
) -> None:
    """Validate internal communication key sent by Java Core backend."""
    if (
        not x_internal_key
        or not settings.ai_internal_key
        or not secrets.compare_digest(x_internal_key, settings.ai_internal_key)
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Invalid or missing X-Internal-Key header",
        )
