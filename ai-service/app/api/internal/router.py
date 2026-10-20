from __future__ import annotations

from app.core.internal_auth import verify_internal_key
from fastapi import APIRouter, Depends

internal_router = APIRouter(
    prefix="/internal",
    dependencies=[Depends(verify_internal_key)],
    tags=["internal"],
)


@internal_router.get("/health")
async def internal_health() -> dict[str, str]:
    """Health check for Java Core to AI Service communication."""
    return {"status": "ok", "service": "ai-service"}
