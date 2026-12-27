import test from "node:test";
import assert from "node:assert/strict";
import { applyDelivery, createInningsState, currentBowler, overs, replayInnings, nextDemoInnings } from "../services/cricket-engine.js";
import { validateCommentary } from "../services/commentary-format.js";
import { BUCKETS, getBucket, getPoints, nextEligibleOver, normalizeBucket, readPredictionInput } from "../services/prediction-rules.js";
import { createChatLimiter } from "../services/chat-limiter.js";
import { configuredProviders } from "../services/llm-provider.js";

const squad = ["A", "B"].flatMap(team => Array.from({ length: 11 }, (_, i) => ({
  team, playerId: team + i, player: { name: team + i }, playingXI: true,
  battingOrder: i + 1, bowlingOrder: i >= 6 ? i - 5 : null,
})));
const fresh = target => createInningsState(squad, "A", "B", 20, target);

test("strike, extras and bowling figures follow legal balls", () => {
  const s = fresh(null);
  applyDelivery(s, { runs: 1 });
  assert.equal(s.striker, "A1");
  applyDelivery(s, { extraType: "WIDE", extras: 1 });
  applyDelivery(s, { extraType: "NO_BALL", nonBatExtraType: "LEG_BYE", extras: 2 });
  applyDelivery(s, { extraType: "BYE", extras: 1 });
  assert.equal(s.legalBalls, 2);
  assert.equal(s.runs, 5);
  assert.equal(s.bowlingStats.B6.runs, 3);
  assert.deepEqual(s.extras, { WIDE: 1, NO_BALL: 1, BYE: 1, LEG_BYE: 1 });
  for (let i = 0; i < 4; i++) applyDelivery(s, {});
  assert.equal(overs(s.legalBalls), "1.0");
  assert.equal(currentBowler(s), "B7");
});

test("wickets, run outs, maiden and chase completion", () => {
  const s = fresh(10);
  applyDelivery(s, { dismissalType: "BOWLED" });
  assert.equal(s.striker, "A2");
  applyDelivery(s, { dismissalType: "RUN_OUT", dismissedId: "A1" });
  assert.equal(s.wickets, 2);
  assert.equal(s.bowlingStats.B6.wickets, 1);
  for (let i = 0; i < 4; i++) applyDelivery(s, {});
  assert.equal(s.bowlingStats.B6.maidens, 1);
  applyDelivery(s, { runs: 4, boundary: true });
  applyDelivery(s, { runs: 6, boundary: true });
  assert.equal(s.completed, true);
  assert.throws(() => applyDelivery(s, {}), /INNINGS_COMPLETE/);
});

test("replay preserves batting totals and rejects impossible events", () => {
  const s = fresh(null);
  const balls = [{ runs: 4, boundary: true }, { extraType: "WIDE", extras: 1 }, { runs: 1 }]
    .map(event => applyDelivery(s, event));
  const replay = replayInnings(squad, { battingTeam: "A", bowlingTeam: "B", maxOvers: 20 }, balls);
  assert.equal(replay.runs, 6);
  assert.equal(replay.battingStats.A0.fours, 1);
  assert.equal(replay.striker, s.striker);
  assert.throws(() => applyDelivery(s, { extraType: "WIDE", extras: 1, dismissalType: "BOWLED" }));
  assert.throws(() => applyDelivery(s, { isWicket: true }));
});

test("mock commentary requires one unique line per match and ball", async () => {
  const balls = [{ matchId: "test", seq: 1 }, { matchId: "test", seq: 2 }];
  const mock = async () => JSON.stringify({ lines: balls.map(b => ({ ...b, text: "A recorded delivery." })) });
  assert.equal(validateCommentary(await mock(), balls).size, 2);
  assert.throws(() => validateCommentary('{"lines":[{"matchId":"test","seq":1,"text":"x"},{"matchId":"test","seq":1,"text":"y"}]}', balls));
});

test("completed innings alternate within a bounded two-innings cycle", () => {
  const first = { cycle: 3, number: 1, completed: true, battingTeam: "India", bowlingTeam: "Australia" };
  const second = nextDemoInnings(first);
  assert.deepEqual(second, { cycle: 3, number: 2, battingTeam: "Australia", bowlingTeam: "India" });
  assert.deepEqual(nextDemoInnings({ ...second, completed: true }),
    { cycle: 4, number: 1, battingTeam: "India", bowlingTeam: "Australia" });
  assert.throws(() => nextDemoInnings({ ...first, completed: false }));
});

test("prediction bucket boundaries and adjacent scoring", () => {
  assert.deepEqual([0, 5, 6, 10, 11].map(getBucket), [BUCKETS[0], BUCKETS[0], BUCKETS[1], BUCKETS[1], BUCKETS[2]]);
  assert.equal(getPoints(BUCKETS[0], BUCKETS[0]), 10);
  assert.equal(getPoints(BUCKETS[0], BUCKETS[1]), 3);
  assert.equal(getPoints(BUCKETS[0], BUCKETS[2]), 0);
});

test("assignment bucket values map to stored prediction buckets", () => {
  assert.deepEqual(["0-5", "6-10", "11+"].map(normalizeBucket), BUCKETS);
  assert.deepEqual(BUCKETS.map(normalizeBucket), BUCKETS);
  assert.equal(normalizeBucket("invalid"), "invalid");
  assert.deepEqual(readPredictionInput({ innings: 1, over: 2, bucket: "6-10" }),
    { inningsNumber: 1, overNumber: 2, bucket: "RUNS_6_10" });
  assert.deepEqual(readPredictionInput({ inningsNumber: 1, overNumber: 2, bucket: "RUNS_6_10" }),
    { inningsNumber: 1, overNumber: 2, bucket: "RUNS_6_10" });
});

test("only the next over is eligible, including after an illegal first delivery", () => {
  assert.equal(nextEligibleOver(0, false), 1);
  assert.equal(nextEligibleOver(0, true), 2);
  assert.equal(nextEligibleOver(5, true), 2);
  assert.equal(nextEligibleOver(6, false), 2);
  assert.equal(nextEligibleOver(6, true), 3);
});

test("chat allows five attempts per user per rolling window", () => {
  let now = 0;
  const limiter = createChatLimiter(() => now);
  for (let i = 0; i < 5; i++) limiter.check("fan");
  assert.throws(() => limiter.check("fan"), /CHAT_RATE_LIMIT/);
  limiter.check("other");
  now = 10000;
  limiter.prune();
  assert.doesNotThrow(() => limiter.check("fan"));
});

test("provider uses mocked responses and respects rate-limit delay", async () => {
  assert.deepEqual(configuredProviders({}), []);
  const [provider] = configuredProviders({ GEMINI_KEY: "test-only" });
  const response = await provider.generate("system", "prompt", async () => ({
    ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "Mock line" }] } }] }),
  }));
  assert.equal(response, "Mock line");
  await assert.rejects(provider.generate("system", "prompt", async () => ({
    ok: false, status: 429, headers: { get: () => "120" },
  })), error => error.code === "HTTP_429" && error.retryAfter === 120000);
});
