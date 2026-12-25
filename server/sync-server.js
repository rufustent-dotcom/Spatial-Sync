import { WebSocketServer } from 'ws';

const PORT = Number(process.env.SYNC_PORT || 8788);
const wss = new WebSocketServer({ host: '127.0.0.1', port: PORT });

// rooms: Map<roomId, { clients: Set<WebSocket>, entities: Map<entityId, object> }>
const rooms = new Map();

function getRoom(roomId) {
  if (!rooms.has(roomId)) {
    rooms.set(roomId, { clients: new Set(), entities: new Map() });
  }
  return rooms.get(roomId);
}

function broadcast(room, sender, payload) {
  const data = JSON.stringify(payload);
  for (const client of room.clients) {
    if (client !== sender && client.readyState === 1) {
      client.send(data);
    }
  }
}

wss.on('connection', (ws) => {
  let currentRoomId = null;

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (msg.type === 'join' && msg.roomId) {
      currentRoomId = String(msg.roomId);
      const room = getRoom(currentRoomId);
      room.clients.add(ws);

      // Send current room snapshot to the newly joined peer
      ws.send(
        JSON.stringify({
          type: 'snapshot',
          roomId: currentRoomId,
          entities: Object.fromEntries(room.entities)
        })
      );
      return;
    }

    if (msg.type === 'transform' && currentRoomId && msg.entityId) {
      const room = getRoom(currentRoomId);
      const existing = room.entities.get(msg.entityId);

      // Last-write-wins using client timestamp
      if (!existing || msg.ts >= existing.ts) {
        const record = {
          entityId: msg.entityId,
          position: msg.position,
          rotation: msg.rotation,
          scale: msg.scale,
          ts: msg.ts,
          senderId: msg.senderId
        };
        room.entities.set(msg.entityId, record);
        broadcast(room, ws, { type: 'transform', ...record });
      }
    }
  });

  ws.on('close', () => {
    if (!currentRoomId) return;
    const room = rooms.get(currentRoomId);
    if (!room) return;
    room.clients.delete(ws);
    if (room.clients.size === 0) {
      rooms.delete(currentRoomId);
    }
  });
});

console.log(`Spatial-Sync WS relay listening on ws://127.0.0.1:${PORT}`);
