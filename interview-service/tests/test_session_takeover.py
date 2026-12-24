"""Single-instance session ownership and provider cleanup regressions."""

import asyncio
import uuid
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.testclient import TestClient

from app.api.ws.connection_manager import ConnectionManager, SESSION_SUPERSEDED
from app.voice.base import VoiceEvent, VoiceEventType
from app.voice.gateway import VoiceGateway


def test_real_websocket_transport_supports_takeover_and_takeback():
    """Exercise ASGI close frames and gateway cleanup with three real WS clients."""
    mgr = ConnectionManager()
    sid = str(uuid.uuid4())
    session = SimpleNamespace(
        session_token="valid", token_expires_at=datetime.now(UTC) + timedelta(hours=1),
        status="ACTIVE", snapshot_data={}, cv_id=None, language="vi",
        current_state="INTRODUCTION", candidate_id=uuid.uuid4(), job_id=uuid.uuid4(),
    )
    db = AsyncMock()
    db.scalars.return_value = MagicMock(all=MagicMock(return_value=[]))
    providers = [make_provider()[0] for _ in range(3)]
    application = FastAPI()

    @application.websocket("/interview/{session_id}")
    async def endpoint(websocket: WebSocket, session_id: str):
        await VoiceGateway().handle_connection(websocket, session_id, db)

    with (
        patch("app.voice.gateway.manager", mgr),
        patch("app.voice.gateway._get_session", AsyncMock(return_value=session)),
        patch("app.voice.gateway.ProviderFactory.get_provider", side_effect=providers),
        patch("app.services.usage_tracker.schedule_touch_session_alive"),
        patch("app.services.usage_tracker.schedule_clear_session_alive"),
        TestClient(application) as client,
    ):
        url = f"/interview/{sid}?token=valid"
        with client.websocket_connect(url) as first:
            assert first.receive_json()["type"] == "SESSION_READY"
            with client.websocket_connect(url) as second:
                assert second.receive_json()["type"] == "SESSION_READY"
                with pytest.raises(WebSocketDisconnect) as closed:
                    first.receive_json()
                assert closed.value.code == SESSION_SUPERSEDED
                with client.websocket_connect(url) as takeback:
                    assert takeback.receive_json()["type"] == "SESSION_READY"
                    with pytest.raises(WebSocketDisconnect) as closed:
                        second.receive_json()
                    assert closed.value.code == SESSION_SUPERSEDED
                    takeback.send_bytes(b"current owner audio")
                    takeback.send_json({"type": "DISCONNECT"})

    for provider in providers:
        provider.close_session.assert_awaited_once()
    providers[2].handle_audio_chunk.assert_awaited_once_with(b"current owner audio")
    assert not mgr._connections


class Socket:
    def __init__(self, token="valid"):
        self.query_params = {"token": token}
        self.accept = AsyncMock()
        self.close = AsyncMock()
        self.send_bytes = AsyncMock()
        self.send_json = AsyncMock()
        self.incoming = asyncio.Queue()

    async def receive(self):
        # Deliberately never acknowledge server close: cleanup must not depend
        # on a responsive browser or TCP connection.
        return await self.incoming.get()


def make_provider(block_start=False):
    started = asyncio.Event()
    closed = asyncio.Event()
    provider = SimpleNamespace(
        current_state="INTRODUCTION",
        current_objective="Introduction",
        close_session=AsyncMock(side_effect=closed.set),
        handle_audio_chunk=AsyncMock(),
        complete_session=AsyncMock(),
        on_event=None,
    )

    async def start(context, on_event):
        provider.on_event = on_event
        started.set()
        if block_start:
            await asyncio.Event().wait()

    provider.start_session = AsyncMock(side_effect=start)
    return provider, started, closed


@pytest.mark.asyncio
@pytest.mark.parametrize("block_start", [False, True])
async def test_takeover_closes_old_provider_without_waiting_for_client(block_start):
    mgr = ConnectionManager()
    sid = str(uuid.uuid4())
    session = SimpleNamespace(
        session_token="valid", token_expires_at=datetime.now(UTC) + timedelta(hours=1),
        status="ACTIVE", snapshot_data={}, cv_id=None, language="vi",
        current_state="INTRODUCTION", candidate_id=uuid.uuid4(), job_id=uuid.uuid4(),
    )
    db = AsyncMock()
    db.scalars.return_value = MagicMock(all=MagicMock(return_value=[]))
    old_ws, new_ws = Socket(), Socket()
    old, old_started, old_closed = make_provider(block_start)
    new, new_started, new_closed = make_provider()
    tasks = []

    with (
        patch("app.voice.gateway.manager", mgr),
        patch("app.voice.gateway._get_session", AsyncMock(return_value=session)),
        patch("app.voice.gateway.ProviderFactory.get_provider", side_effect=[old, new]),
        patch("app.services.usage_tracker.schedule_touch_session_alive"),
        patch("app.services.usage_tracker.schedule_clear_session_alive"),
    ):
        try:
            tasks.append(asyncio.create_task(VoiceGateway().handle_connection(old_ws, sid, db)))
            await asyncio.wait_for(old_started.wait(), 1)

            # Invalid credentials must never evict the existing owner.
            rejected = Socket(token="invalid")
            await VoiceGateway().handle_connection(rejected, sid, db)
            assert mgr.is_current(sid, old_ws)
            rejected.close.assert_awaited_once_with(code=4401)

            tasks.append(asyncio.create_task(VoiceGateway().handle_connection(new_ws, sid, db)))
            await asyncio.wait_for(new_started.wait(), 1)
            await asyncio.wait_for(old_closed.wait(), 1)
            await asyncio.wait_for(tasks[0], 1)
            assert old_ws.close.await_args.kwargs["code"] == SESSION_SUPERSEDED
            old.close_session.assert_awaited_once()
            assert mgr.is_current(sid, new_ws)
            assert not new_closed.is_set()

            # A late provider callback must not emit audio to the old socket.
            await old.on_event(VoiceEvent(type=VoiceEventType.AI_AUDIO_CHUNK, audio=b"late"))
            old_ws.send_bytes.assert_not_awaited()
            new_ws.incoming.put_nowait({"type": "websocket.receive", "bytes": b"new audio"})
            new_ws.incoming.put_nowait({"type": "websocket.receive", "text": '{"type":"DISCONNECT"}'})
            await asyncio.wait_for(tasks[1], 1)
            new.handle_audio_chunk.assert_awaited_once_with(b"new audio")
            new.close_session.assert_awaited_once()
            assert not mgr.is_current(sid, new_ws)
        finally:
            for task in tasks:
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)


@pytest.mark.asyncio
async def test_stale_complete_command_cannot_finalize_new_owners_session():
    mgr = ConnectionManager()
    old_ws, new_ws = Socket(), Socket()
    provider, _, _ = make_provider()
    sid = str(uuid.uuid4())
    with (
        patch("app.voice.gateway.manager", mgr),
        patch("app.services.usage_tracker.schedule_touch_session_alive"),
        patch("app.services.usage_tracker.schedule_clear_session_alive"),
    ):
        await mgr.connect(sid, old_ws)
        await mgr.connect(sid, new_ws)
        old_ws.incoming.put_nowait({"type": "websocket.receive", "text": '{"type":"COMPLETE"}'})
        await VoiceGateway()._client_message_loop(old_ws, sid, uuid.UUID(sid), provider)
        provider.complete_session.assert_not_awaited()
        await mgr.disconnect(sid, new_ws)


@pytest.mark.asyncio
async def test_repeated_takeovers_keep_latest_owner_even_if_old_close_fails():
    mgr = ConnectionManager()
    sockets = [Socket() for _ in range(3)]
    sockets[0].close.side_effect = RuntimeError("already gone")
    with (
        patch("app.services.usage_tracker.schedule_touch_session_alive"),
        patch("app.services.usage_tracker.schedule_clear_session_alive") as clear_alive,
    ):
        signals = [await mgr.connect("same-session", ws) for ws in sockets]
        assert [signal.is_set() for signal in signals] == [True, True, False]
        for old_ws in sockets[:2]:
            await mgr.disconnect("same-session", old_ws)
        clear_alive.assert_not_called()
        assert mgr.is_current("same-session", sockets[2])
        await mgr.disconnect("same-session", sockets[2])
        assert not mgr._superseded
