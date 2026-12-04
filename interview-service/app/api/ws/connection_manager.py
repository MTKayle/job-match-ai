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

    async def disconnect(self, session_id: str, websocket: WebSocket | None = None) -> None:
        """Remove the WebSocket registration for session_id if it matches the disconnecting socket."""
        should_clear_alive = False
        async with self._lock:
            current = self._connections.get(session_id)
            if websocket is None or current is websocket:
                self._connections.pop(session_id, None)
                should_clear_alive = True
        if should_clear_alive:
            try:
                from app.services.usage_tracker import schedule_clear_session_alive
                schedule_clear_session_alive(session_id)
            except Exception:
                pass
            logger.info("WebSocket disconnected: session=%s", session_id)
        else:
            logger.info(
                "Skipped stale WebSocket disconnect cleanup for session=%s (newer connection active).",
                session_id,
            )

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
            while self._connections.get(session_id) is websocket:
                await asyncio.sleep(interval)
                if self._connections.get(session_id) is not websocket:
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
