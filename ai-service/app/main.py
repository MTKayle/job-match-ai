from __future__ import annotations

from fastapi import FastAPI

from app.api.internal.router import internal_router
from app.core.config import settings

app = FastAPI(title="JobMatch AI — AI Service", version="0.1.0", debug=settings.debug)
app.include_router(internal_router)


@app.get("/health", tags=["health"])
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "jobmatch-ai-service"}
