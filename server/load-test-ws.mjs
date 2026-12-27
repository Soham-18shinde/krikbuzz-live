import { createServer } from "node:http";
import { performance } from "node:perf_hooks";
import WebSocket from "ws";
import { attachWebSocketServer, broadcastBall } from "./services/websocket.service.js";

const remoteIndex = process.argv.indexOf("--url");
const remote = remoteIndex >= 0 ? process.argv[remoteIndex + 1] : null;
if (remoteIndex >= 0 && !remote) throw new Error("--url requires a full WebSocket URL");
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const history = [{ matchId: "load-test", seq: 1 }, { matchId: "load-test", seq: 2 }];
const sentAt = new Map();
const latencies = [];
const clients = [];
let server, wss, url, errors = 0, gaps = 0, duplicates = 0, received = 0;

async function until(check) {
  const deadline = Date.now() + 15000;
  while (!check()) {
    if (Date.now() > deadline) throw new Error("Timed out waiting for clients");
    await wait(10);
  }
}

function connect(client, since) {
  const target = new URL(url);
  target.searchParams.set("since", String(since));
  const ws = new WebSocket(target);
  client.ws = ws;
  ws.on("error", () => errors++);
  ws.on("message", raw => {
    const message = JSON.parse(raw.toString());
    if (message.type !== "ball") return;
    if (!Number.isSafeInteger(message.seq)) { errors++; return; }
    if (message.seq <= client.last) duplicates++;
    else if (message.seq !== client.last + 1) gaps++;
    client.last = Math.max(client.last, message.seq);
    received++;
    if (!remote && sentAt.has(message.seq)) latencies.push(performance.now() - sentAt.get(message.seq));
    if (remote && Number.isFinite(Date.parse(message.createdAt))) {
      latencies.push(Date.now() - Date.parse(message.createdAt));
    }
  });
}

function percentile(sorted, p) {
  return sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)]?.toFixed(2) ?? "n/a";
}

try {
  if (remote) url = remote;
  else {
    server = createServer();
    wss = attachWebSocketServer(server, { getHistory: async (_, since) => {
      const snapshot = history.filter(b => b.seq > since);
      await wait(25);
      return snapshot;
    } });
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    url = `ws://127.0.0.1:${server.address().port}/ws?matchId=load-test`;
  }
  const initial = Number(new URL(url).searchParams.get("since") || 0);
  for (let i = 0; i < 50; i++) {
    const client = { last: initial };
    clients.push(client);
    connect(client, initial);
  }
  await until(() => clients.every(c => c.ws.readyState === WebSocket.OPEN));
  if (!remote) await until(() => clients.every(c => c.last === 2));
  else await wait(2000);
  const reconnecting = clients.slice(0, 25);
  for (const client of reconnecting) client.ws.close();
  await until(() => reconnecting.every(c => c.ws.readyState === WebSocket.CLOSED));
  for (const client of reconnecting) connect(client, client.last);
  await until(() => clients.every(c => c.ws.readyState === WebSocket.OPEN));
  if (remote) await wait(15000);
  else {
    for (let seq = 3; seq <= 20; seq++) {
      const ball = { matchId: "load-test", seq };
      history.push(ball);
      sentAt.set(seq, performance.now());
      broadcastBall(ball);
      await wait(20);
    }
    await until(() => clients.every(c => c.last === 20));
  }
  const sorted = latencies.sort((a, b) => a - b);
  console.log(JSON.stringify({
    mode: remote ? "remote passive, createdAt to arrival (clock dependent)" : "local fixture, publish to arrival",
    clients: 50, reconnects: 25, received, gaps, duplicates, errors, latencySamples: sorted.length,
    p50Ms: percentile(sorted, 0.5), p95Ms: percentile(sorted, 0.95),
    p99Ms: percentile(sorted, 0.99), maxMs: sorted.at(-1)?.toFixed(2) ?? "n/a",
  }, null, 2));
  if (errors || gaps || duplicates || (!remote && (received !== 1000 || sorted.length !== 900))) process.exitCode = 1;
} finally {
  for (const client of clients) client.ws?.terminate();
  if (wss) await new Promise(resolve => wss.close(resolve));
  if (server) await new Promise(resolve => server.close(resolve));
}
