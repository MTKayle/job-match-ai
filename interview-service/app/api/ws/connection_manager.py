"""WebSocket Connection Manager – tracks active WS connections per session."""

from __future__ import annotations

import asyncio
import logging
from typing import Any

from fastapi import WebSocket

logger = logging.getLogger(__name__)


class ConnectionManager:
    """Thread-safe registry of active WebSocket connections indexed by session_id."""

    def __init__(self) -> None:
        self._connections: dict[str, WebSocket] = {}
        self._lock = asyncio.Lock()

    async def connect(self, session_id: str, websocket: WebSocket) -> None:
        """Register a new WebSocket for session_id. Closes any existing connection first."""
        async with self._lock:
            existing = self._connections.get(session_id)
            if existing is not None:
                logger.info("Closing existing WS connection for session %s (reconnect).", session_id)
                try:
                    await existing.close(code=4000)
                except Exception:
                    pass
            self._connections[session_id] = websocket
        try:
            from app.services.usage_tracker import schedule_touch_session_alive
            schedule_touch_session_alive(session_id)
        except Exception:
            pass
        logger.info("WebSocket connected: session=%s", session_id)

    async def disconnect(self, session_id: str) -> None:
        """Remove the WebSocket registration for session_id."""
        async with self._lock:
            self._connections.pop(session_id, None)
        try:
            from app.services.usage_tracker import schedule_clear_session_alive
            schedule_clear_session_alive(session_id)
        except Exception:
            pass
        logger.info("WebSocket disconnected: session=%s", session_id)

    async def send_bytes(self, session_id: str, data: bytes) -> None:
        """Send binary data to the registered WebSocket for session_id."""
        ws = self._connections.get(session_id)
        if ws:
            try:
                await ws.send_bytes(data)
            except Exception as exc:
                logger.warning("send_bytes failed for session %s: %s", session_id, exc)

    async def send_json(self, session_id: str, data: dict[str, Any]) -> None:
        """Send a JSON message to the registered WebSocket for session_id."""
        ws = self._connections.get(session_id)
        if ws:
            try:
                await ws.send_json(data)
            except Exception as exc:
                logger.warning("send_json failed for session %s: %s", session_id, exc)

    async def run_heartbeat(
        self, session_id: str, websocket: WebSocket, interval: int = 30
    ) -> None:
        """Send periodic PING frames to keep the WebSocket alive."""
        try:
            while session_id in self._connections:
                await asyncio.sleep(interval)
                if session_id not in self._connections:
                    break
                try:
                    await websocket.send_json({"type": "PING"})
                    from app.services.usage_tracker import schedule_touch_session_alive
                    schedule_touch_session_alive(session_id)
                except Exception:
                    break
        except asyncio.CancelledError:
            pass


manager = ConnectionManager()
