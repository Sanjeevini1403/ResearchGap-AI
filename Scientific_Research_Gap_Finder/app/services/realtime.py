import asyncio
import json
from collections import defaultdict
from datetime import datetime, timezone
from fastapi import WebSocket
from app import db


class ConnectionManager:
    """Manages real-time WebSocket subscribers across Web & Mobile clients."""

    def __init__(self) -> None:
        self._rooms: dict[str, set[WebSocket]] = defaultdict(set)
        self._lock = asyncio.Lock()

    async def connect(self, websocket: WebSocket, workspace_id: str = "default") -> None:
        await websocket.accept()
        async with self._lock:
            self._rooms[workspace_id].add(websocket)
            self._rooms["*"].add(websocket)

    async def disconnect(self, websocket: WebSocket, workspace_id: str = "default") -> None:
        async with self._lock:
            self._rooms[workspace_id].discard(websocket)
            self._rooms["*"].discard(websocket)

    async def broadcast(self, workspace_id: str, event_type: str, payload: dict, persist_activity: bool = False) -> None:
        message = {
            "event": event_type,
            "workspace_id": workspace_id,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "payload": payload,
        }
        if persist_activity:
            db.add_activity_event(
                workspace_id=workspace_id,
                event_type=event_type,
                title=str(payload.get("title") or event_type),
                detail=str(payload.get("detail") or payload.get("message") or ""),
            )

        encoded = json.dumps(message)
        async with self._lock:
            targets = list(self._rooms.get(workspace_id, set()) | self._rooms.get("*", set()))

        stale: list[WebSocket] = []
        for ws in targets:
            try:
                await ws.send_text(encoded)
            except Exception:
                stale.append(ws)
        if stale:
            async with self._lock:
                for ws in stale:
                    for room in self._rooms.values():
                        room.discard(ws)

    def active_connections(self) -> int:
        return len(self._rooms.get("*", set()))


manager = ConnectionManager()
