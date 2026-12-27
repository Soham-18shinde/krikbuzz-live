import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import express from "express";
import WebSocket from "ws";

async function waitFor(predicate) {
  for (let i = 0; i < 200; i++) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  throw new Error("Timed out waiting for delivery");
}

test("disposable PostgreSQL serializes predictions and settles completed overs", {
  skip: !process.env.TEST_DATABASE_URL,
}, async () => {
  const url = new URL(process.env.TEST_DATABASE_URL);
  if (!["127.0.0.1", "localhost"].includes(url.hostname) || url.pathname !== "/krikbuzz_test") {
    throw new Error("A local krikbuzz_test database is required");
  }
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const { default: db } = await import("../config/db.js");
  const { submitPrediction, settleCompletedOver, getLeaderboard } = await import("../services/prediction.service.js");
  const { addBall } = await import("../services/ball.service.js");
  const id = randomUUID();
  try {
    const user = await db.user.create({ data: { name: "Fixture fan", email: `${id}@example.test`, passwordHash: "fixture" } });
    const match = await db.match.create({ data: { id, teamA: "A", teamB: "B", status: "LIVE",
      innings: { create: { number: 1, battingTeam: "A", bowlingTeam: "B" } } }, include: { innings: true } });
    const inningsId = match.innings[0].id;
    const predict = overNumber => submitPrediction({ userId: user.id, matchId: id,
      inningsNumber: 1, overNumber, bucket: "RUNS_6_10" });
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => predict(1)));
    assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
    assert.ok(results.filter(r => r.status === "rejected").every(r => r.reason.code === "P2002"));
    await assert.rejects(predict(3), /INVALID_OVER/);
    await addBall(id, inningsId, { runs: 0, extras: 1, isLegal: false });
    await assert.rejects(predict(1), /PREDICTION_LOCKED/);
    const { createPrediction } = await import("../controllers/prediction.controller.js");
    let status, response;
    const res = { status(code) { status = code; return this; }, json(body) { response = body; return this; } };
    await createPrediction({ user: { userId: user.id }, params: { id },
      body: { innings: 1, over: 2, bucket: "6-10" } }, res);
    assert.equal(status, 201);
    assert.equal(response.prediction.overNumber, 2);
    assert.equal(response.prediction.bucket, "RUNS_6_10");
    for (let i = 0; i < 6; i++) await addBall(id, inningsId, { runs: 1 });
    const first = await db.prediction.findFirst({ where: { matchId: id, overNumber: 1 } });
    assert.equal(first.points, 10);
    assert.ok(first.settledAt);
    await addBall(id, inningsId, { runs: 2 });
    await db.$transaction(tx => settleCompletedOver(tx, inningsId, 1, true));
    const second = await db.prediction.findFirst({ where: { matchId: id, overNumber: 2 } });
    assert.equal(second.points, 3);
    assert.ok(second.settledAt);
    assert.equal((await getLeaderboard(id))[0].points, 13);

    const { default: matches } = await import("../routes/match.routes.js");
    const { default: predictions } = await import("../routes/prediction.routes.js");
    const { default: chat } = await import("../routes/chat.routes.js");
    const { attachWebSocketServer, publishBall } = await import("../services/websocket.service.js");
    const app = express();
    app.use(express.json());
    app.use("/api/matches", matches, predictions, chat);
    const server = createServer(app);
    const wss = attachWebSocketServer(server);
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const received = [];
    let socket;
    try {
      const get = path => fetch(`${base}${path}`);
      const listed = await (await get("/api/matches")).json();
      assert.ok(listed.some(m => m.id === id));
      assert.equal((await (await get(`/api/matches/${id}`)).json()).id, id);
      assert.equal((await get(`/api/matches/${id}/balls?since=-1`)).status, 400);
      const history = await (await get(`/api/matches/${id}/balls?since=6`)).json();
      assert.deepEqual(history.balls.map(b => b.seq), [7, 8]);
      assert.equal((await (await get(`/api/matches/${id}/leaderboard`)).json()).leaderboard[0].points, 13);
      assert.equal((await get(`/api/matches/${id}/chat`)).status, 200);
      const ask = await fetch(`${base}/api/matches/${id}/ask`, { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: "What is the current score?" }) });
      assert.equal(ask.status, 200);
      assert.match((await ask.json()).answer, /A are 9\/0 after 1\.1 overs/);
      socket = new WebSocket(`ws://127.0.0.1:${server.address().port}/ws?matchId=${id}&since=6`);
      socket.on("message", raw => received.push(JSON.parse(raw)));
      await waitFor(() => received.length >= 2);
      const ball = await addBall(id, inningsId, { runs: 1 });
      publishBall(ball);
      await waitFor(() => received.length >= 3);
      assert.deepEqual(received.map(m => m.seq), [7, 8, 9]);
      assert.ok(received.every(m => m.type === "ball" && Number.isSafeInteger(m.seq) && !("data" in m)));
      assert.deepEqual((await (await get(`/api/matches/${id}/balls?since=8`)).json()).balls[0].seq, 9);
    } finally {
      socket?.terminate();
      await new Promise(resolve => wss.close(resolve));
      await new Promise(resolve => server.close(resolve));
    }

    const { ensureDemoData } = await import("../services/demo-data.js");
    await db.$transaction(tx => ensureDemoData(tx));
    const squad = await db.matchPlayer.findMany({ where: { matchId: "demo" } });
    const summaryMatch = await db.match.create({ data: { id: randomUUID(), teamA: "India", teamB: "Australia",
      status: "LIVE", innings: { create: { number: 1, maxOvers: 1, battingTeam: "India", bowlingTeam: "Australia" } } },
      include: { innings: true } });
    await db.matchPlayer.createMany({ data: squad.map(p => ({ ...p, matchId: summaryMatch.id })) });
    const summaryInnings = summaryMatch.innings[0].id;
    for (let i = 0; i < 6; i++) await addBall(summaryMatch.id, summaryInnings, { runs: 1 });
    const { processCommentaryBatch } = await import("../services/commentary.service.js");
    let calls = 0;
    const provider = { name: "mock", async generate(_system, prompt) {
      calls++;
      const facts = JSON.parse(prompt);
      return JSON.stringify({ highlights: ["score", ...["batting", "bowling", "partnership"].filter(key => facts[key])] });
    } };
    await processCommentaryBatch([provider]);
    const summary = await db.inningsSummary.findUnique({ where: { inningsId: summaryInnings } });
    assert.equal(summary.status, "GENERATED");
    assert.match(summary.text, /India finished on 6\/0/);
    const { getScorecard } = await import("../services/scorecard.service.js");
    assert.equal((await getScorecard(summaryMatch.id, 1, 1)).summary.text, summary.text);
    await processCommentaryBatch([provider]);
    assert.equal(calls, 1);
  } finally { await db.$disconnect(); }
});
