import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { performance } from "node:perf_hooks";
import WebSocket from "ws";
import { attachWebSocketServer, broadcastBall, broadcastChat } from "../services/websocket.service.js";

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(predicate) {
  for (let i = 0; i < 200; i++) {
    if (predicate()) return;
    await wait(10);
  }
  throw new Error("Timed out waiting for clients");
}

test("50 clients replay and receive live deliveries and chat", async t => {
  const matchId = "local-test";
  const history = [{ matchId, seq: 1 }];
  const server = createServer();
  const wss = attachWebSocketServer(server, { getHistory: async (_, since) => {
    const snapshot = history.filter(b => b.seq > since);
    await wait(50);
    return snapshot;
  } });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const clients = [], messages = Array.from({ length: 50 }, () => []);
  let sentAt = 0;
  const latencies = [];
  t.after(async () => {
    for (const client of clients) client.terminate();
    await new Promise(resolve => wss.close(resolve));
    await new Promise(resolve => server.close(resolve));
  });
  for (let i = 0; i < 50; i++) {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=${matchId}&since=0`);
    clients.push(socket);
    socket.on("message", raw => {
      const message = JSON.parse(raw);
      messages[i].push(message);
      if (message.type === "ball" && message.seq === 3) latencies.push(performance.now() - sentAt);
    });
  }
  await until(() => clients.every(c => c.readyState === WebSocket.OPEN));
  const second = { matchId, seq: 2 };
  history.push(second);
  broadcastBall(second);
  await until(() => messages.every(m => m.filter(x => x.type === "ball").length >= 2));
  const third = { matchId, seq: 3 };
  history.push(third);
  sentAt = performance.now();
  broadcastBall(third);
  broadcastChat({ matchId, id: "chat-1", text: "Good over" });
  await until(() => messages.every(m => m.some(x => x.type === "chat") && m.filter(x => x.type === "ball").length >= 3));
  for (const received of messages) {
    assert.deepEqual(received.filter(m => m.type === "ball").map(m => m.seq), [1, 2, 3]);
    assert.ok(received.filter(m => m.type === "ball").every(m => Number.isSafeInteger(m.seq) && !('data' in m)));
  }
  assert.equal(latencies.length, 50);
  assert.ok(Math.max(...latencies) < 1000);
  assert.ok(clients.every(c => c.readyState === WebSocket.OPEN));
  t.diagnostic(`50 clients, max broadcast latency ${Math.max(...latencies).toFixed(2)} ms, no missing or duplicate balls`);
  const remoteAt = performance.now();
  history.push({ matchId, seq: 4 });
  await until(() => messages.every(m => m.filter(x => x.type === "ball").length >= 4));
  const syncMs = performance.now() - remoteAt;
  for (const received of messages) {
    assert.deepEqual(received.filter(m => m.type === "ball").map(m => m.seq), [1, 2, 3, 4]);
  }
  t.diagnostic(`Remote delivery reconciliation took ${syncMs.toFixed(2)} ms for 50 clients`);
});

test("flat ball payload survives reconnect, replay and innings rollover", async t => {
  const matchId = "reconnect-test";
  const makeBall = (seq, inningsId) => ({
    seq, matchId, inningsId, overNumber: 19, ballNumber: 4,
    batter: "Batter", bowler: "Bowler", runs: 1, extras: 0,
    isWicket: false, isLegal: true, id: `ball-${seq}`,
  });
  const history = [makeBall(1, "first"), makeBall(2, "first")];
  const server = createServer();
  let replayStarted = false;
  const wss = attachWebSocketServer(server, { getHistory: async (_, since) => {
    const snapshot = history.filter(b => b.seq > since);
    replayStarted = true;
    await wait(50);
    return snapshot;
  } });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const sockets = [];
  const connect = since => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=${matchId}&since=${since}`);
    const messages = [];
    ws.on("message", raw => messages.push(JSON.parse(raw)));
    sockets.push(ws);
    return { ws, messages };
  };
  t.after(async () => {
    for (const ws of sockets) ws.terminate();
    await new Promise(resolve => wss.close(resolve));
    await new Promise(resolve => server.close(resolve));
  });
  const first = connect(0);
  await until(() => first.messages.length === 2);
  assert.deepEqual(first.messages, history.map(ball => ({ type: "ball", ...ball })));
  first.ws.close();
  await until(() => first.ws.readyState === WebSocket.CLOSED);
  history.push(makeBall(3, "first"), makeBall(4, "second"));
  replayStarted = false;
  const second = connect(2);
  await until(() => replayStarted);
  const live = makeBall(5, "second");
  history.push(live);
  broadcastBall(live);
  await until(() => second.messages.length === 3);
  assert.deepEqual(second.messages, history.slice(2).map(ball => ({ type: "ball", ...ball })));
  assert.ok(second.messages.every(m => m.type === "ball" && Number.isInteger(m.seq) && !("data" in m)));
});

test("oversized queued output disconnects a slow consumer for replay", async t => {
  const server = createServer();
  const wss = attachWebSocketServer(server, { getHistory: async () => [] });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const ws = new WebSocket(`ws://127.0.0.1:${server.address().port}/ws?matchId=slow-test&since=0`);
  t.after(async () => {
    ws.terminate();
    await new Promise(resolve => wss.close(resolve));
    await new Promise(resolve => server.close(resolve));
  });
  await until(() => ws.readyState === WebSocket.OPEN);
  const closed = new Promise(resolve => ws.once("close", code => resolve(code)));
  broadcastBall({ matchId: "slow-test", seq: 1, text: "x".repeat(1024 * 1024) });
  assert.equal(await closed, 1013);
});
