"""Authentication dependencies and security helpers for Interview Service."""

from __future__ import annotations

import logging
import secrets

from fastapi import Header, HTTPException, status

from app.core.config import settings

logger = logging.getLogger(__name__)


async def validate_internal_key(
    x_internal_key: str | None = Header(default=None, alias="X-Internal-Key"),
) -> str:
    """Validate internal microservice secret key for Java Core <-> Interview Service communication.

    Returns 403 Forbidden if missing or invalid.
    """
    if not x_internal_key or not secrets.compare_digest(
        x_internal_key, settings.ai_internal_key
    ):
        logger.warning(
            "Unauthorized internal API access attempt with key: %s", x_internal_key
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Invalid or missing internal key",
        )
    return x_internal_key
