"""WebSocket endpoint for real-time AI mock interview sessions."""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, WebSocket
from sqlalchemy.ext.asyncio import AsyncSession

# Re-export GeminiLiveSession and manager so existing tests patching
# app.api.ws.interview_ws.GeminiLiveSession or referencing manager continue to work seamlessly.
from app.ai.live_client import GeminiLiveSession
from app.api.ws.connection_manager import manager
from app.db.session import get_db_session
from app.voice.gateway import VoiceGateway

__all__ = ["GeminiLiveSession", "gateway", "interview_ws_endpoint", "manager", "router"]

router = APIRouter()
logger = logging.getLogger(__name__)

# Constants preserved for backwards compatibility
_CODE_UNAUTHORIZED = 4401
_CODE_FORBIDDEN = 4403

# Singleton gateway instance
gateway = VoiceGateway()


@router.websocket("/interview/{session_id}")
async def interview_ws_endpoint(
    websocket: WebSocket,
    session_id: str,
    db: AsyncSession = Depends(get_db_session),
) -> None:
    """Real-time interview WebSocket endpoint.

    Delegates connection handling, authentication, and audio/text routing to VoiceGateway.
    Passes GeminiLiveSession dynamically so any test patches applied to this module
    are respected by the gateway and LiveS2SProvider.
    """
    await gateway.handle_connection(
        websocket=websocket,
        session_id=session_id,
        db=db,
        live_session_factory=GeminiLiveSession,
    )
