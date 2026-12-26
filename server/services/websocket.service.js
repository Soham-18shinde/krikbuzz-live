
import { WebSocketServer, WebSocket } from "ws";
const getBallsSince = async (...args) => (await import("./ball.service.js")).getBallsSince(...args);

const matchClients = new Map();
const ballEvent = ball => JSON.stringify({ type: "ball", ...ball });

export const attachWebSocketServer = (server, { getHistory = getBallsSince } = {}) => {
  const wss = new WebSocketServer({ noServer: true });
  let syncing = false;
  // Reconcile committed deliveries across replicas and after a missed local broadcast.
  const syncTimer = setInterval(async () => {
    if (syncing || !matchClients.size) return;
    syncing = true;
    try {
      for (const [matchId, clients] of matchClients) {
        const active = [...clients].filter(c => !c.replaying && c.ws.readyState === WebSocket.OPEN);
        if (!active.length) continue;
        const since = Math.min(...active.map(c => c.lastSent));
        try {
          const balls = await getHistory(matchId, since);
          for (const ball of balls) broadcastBall(ball);
        } catch (error) {
          console.error("Delivery synchronization will retry.", error.code || error.name);
        }
      }
    } finally { syncing = false; }
  }, 500);
  syncTimer.unref();
  wss.on("close", () => clearInterval(syncTimer));

  server.on("upgrade", (request, socket, head) => {
    const url = new URL(request.url, "http://localhost");

    if (url.pathname !== "/ws") {
      socket.destroy();
      return;
    }

    const matchId = url.searchParams.get("matchId");
    const since = Number(url.searchParams.get("since") ?? 0);

    if (!matchId || !Number.isSafeInteger(since) || since < 0) {
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit("connection", ws, { matchId, since });
    });
  });

  wss.on("connection", async (ws, { matchId, since }) => {
    const client = {
      ws,
      lastSent: since,
      pending: new Map(),
      pendingEvents: [],
      replaying: true,
    };

    if (!matchClients.has(matchId)) {
      matchClients.set(matchId, new Set());
    }

    const clients = matchClients.get(matchId);
    clients.add(client);
    ws.on("close", () => {
      clients.delete(client);
      if (clients.size === 0) matchClients.delete(matchId);
    });
    ws.on("error", error => console.error("WebSocket error:", error.name));


    const sendBall = (ball) => {
      if (ws.readyState !== WebSocket.OPEN) return;

      ws.send(ballEvent(ball));

      client.lastSent = ball.seq;
    };

    const flushPending = () => {
      while (client.pending.has(client.lastSent + 1)) {
        const nextSeq = client.lastSent + 1;
        const ball = client.pending.get(nextSeq);

        client.pending.delete(nextSeq);
        sendBall(ball);
      }
    };

    try {
      // Replay all previously stored deliveries in sequence order
      const history = await getHistory(matchId, since);

      for (const ball of history) {
        if (ball.seq > client.lastSent) {
          sendBall(ball);
        }
      }

      // Remove live events already included in replay
      for (const seq of client.pending.keys()) {
        if (seq <= client.lastSent) {
          client.pending.delete(seq);
        }
      }

      client.replaying = false;
      flushPending();
      for (const event of client.pendingEvents) {
        if (ws.readyState === WebSocket.OPEN) ws.send(event);
      }
      client.pendingEvents = [];

    } catch (error) {
      console.error("WebSocket replay failed:", error);
      ws.close(1011, "Replay failed");
    }

  });

  return wss;
};

export function broadcastChat(message) {
  const clients = matchClients.get(message.matchId);
  if (!clients) return;
  const event = JSON.stringify({ type: "chat", data: message });
  for (const client of clients) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;
    if (client.replaying) client.pendingEvents.push(event);
    else client.ws.send(event);
  }
}

export const broadcastBall = (ball) => {
  const clients = matchClients.get(ball.matchId);

  if (!clients) return;

  for (const client of clients) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;
    if (ball.seq <= client.lastSent) continue;

    client.pending.set(ball.seq, ball);

    if (!client.replaying) {
      while (client.pending.has(client.lastSent + 1)) {
        const nextSeq = client.lastSent + 1;
        const nextBall = client.pending.get(nextSeq);

        client.pending.delete(nextSeq);

        client.ws.send(ballEvent(nextBall));

        client.lastSent = nextSeq;
      }
    }
  }
};
