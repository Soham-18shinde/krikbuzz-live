import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

test("local backend starts the demo simulator and broadcasts persisted balls", {
  skip: !process.env.TEST_DATABASE_URL, timeout: 30000,
}, async () => {
  const database = new URL(process.env.TEST_DATABASE_URL);
  if (!["localhost", "127.0.0.1"].includes(database.hostname) || database.pathname !== "/krikbuzz_test") {
    throw new Error("A disposable local krikbuzz_test database is required");
  }
  const listener = createServer();
  await new Promise(resolve => listener.listen(0, "127.0.0.1", resolve));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  const cwd = fileURLToPath(new URL("../", import.meta.url));
  // Run with a self-contained environment so local provider settings are never loaded.
  const child = spawn(process.execPath, ["index.js"], { cwd, windowsHide: true, stdio: "ignore", env: {
    PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP,
    DATABASE_URL: process.env.TEST_DATABASE_URL, PORT: String(port), COMMENTARY_WORKER_ENABLED: "false",
    DOTENV_CONFIG_PATH: fileURLToPath(new URL("./no-environment-file", import.meta.url)),
    DOTENV_CONFIG_QUIET: "true", NODE_ENV: "test",
  } });
  let socket;
  const base = `http://127.0.0.1:${port}`;
  const waitFor = async predicate => {
    for (let i = 0; i < 200; i++) {
      if (child.exitCode !== null) throw new Error("Backend exited before verification");
      if (await predicate()) return;
      await pause(75);
    }
    throw new Error("Timed out waiting for local backend");
  };
  try {
    await waitFor(async () => {
      try { return (await fetch(`${base}/api/health`)).ok; } catch { return false; }
    });
    assert.deepEqual(await (await fetch(`${base}/api/health`)).json(), { status: "ok" });
    await waitFor(async () => (await fetch(`${base}/api/matches/demo`)).ok);
    const demo = await (await fetch(`${base}/api/matches/demo`)).json();
    assert.equal(demo.id, "demo");
    assert.equal(demo.squad.filter(p => p.playingXI).length, 22);
    assert.equal(demo.scorecardInnings[0].id, demo.innings.at(-1).id);
    const events = [];
    socket = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=0`);
    socket.on("message", raw => { const event = JSON.parse(raw); if (event.type === "ball") events.push(event); });
    await waitFor(() => events.length >= 2);
    assert.equal(events[1].seq, events[0].seq + 1);
    const elapsed = new Date(events[1].createdAt) - new Date(events[0].createdAt);
    assert.ok(elapsed >= 2500 && elapsed <= 5000, `Unexpected delivery interval ${elapsed} ms`);
    const stored = await (await fetch(`${base}/api/matches/demo/balls?since=${events[0].seq - 1}`)).json();
    assert.deepEqual(stored.balls.slice(0, 2).map(b => b.seq), events.slice(0, 2).map(b => b.seq));
  } finally {
    socket?.terminate();
    child.kill();
  }
});
