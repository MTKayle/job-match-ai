from app.api.internal.assistant_router import router as assistant_router
from app.api.internal.matching_router import (
    deep_match_candidate_endpoint,
    deep_match_recruiter_endpoint,
    router as matching_router,
)
from app.core.internal_auth import verify_internal_key
from fastapi import APIRouter, Depends

internal_router = APIRouter(
    prefix="/internal",
    dependencies=[Depends(verify_internal_key)],
    tags=["internal"],
)

internal_router.include_router(matching_router)
internal_router.include_router(assistant_router)

# Aliases for /internal/deep-match/* direct path
internal_router.add_api_route(
    "/deep-match/candidate",
    deep_match_candidate_endpoint,
    methods=["POST"],
    include_in_schema=False,
)
internal_router.add_api_route(
    "/deep-match/recruiter",
    deep_match_recruiter_endpoint,
    methods=["POST"],
    include_in_schema=False,
)


@internal_router.get("/health")
async def internal_health() -> dict[str, str]:
    """Health check for Java Core to AI Service communication."""
    return {"status": "ok", "service": "ai-service"}

