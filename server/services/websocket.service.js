
import { WebSocketServer, WebSocket } from "ws";
import { getBallsSince } from "./ball.service.js";

const matchClients = new Map();

export const attachWebSocketServer = (server) => {
  const wss = new WebSocketServer({ noServer: true });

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
      replaying: true,
    };

    if (!matchClients.has(matchId)) {
      matchClients.set(matchId, new Set());
    }

    const clients = matchClients.get(matchId);
    clients.add(client);

    console.log(`WebSocket connected: ${matchId}, since=${since}`);

    const sendBall = (ball) => {
      if (ws.readyState !== WebSocket.OPEN) return;

      ws.send(JSON.stringify({
        type: "ball",
        data: ball,
      }));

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
      const history = await getBallsSince(matchId, since);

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

      console.log(`Replay completed. Last sequence: ${client.lastSent}`);
    } catch (error) {
      console.error("WebSocket replay failed:", error);
      ws.close(1011, "Replay failed");
    }

    ws.on("close", () => {
      clients.delete(client);

      if (clients.size === 0) {
        matchClients.delete(matchId);
      }

      console.log(`WebSocket disconnected: ${matchId}`);
    });

    ws.on("error", (error) => {
      console.error("WebSocket error:", error);
    });
  });

  return wss;
};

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

        client.ws.send(JSON.stringify({
          type: "ball",
          data: nextBall,
        }));

        client.lastSent = nextSeq;
      }
    }
  }
};
