import test from "node:test";
import assert from "node:assert/strict";
import { answerWithProvider, matchSnapshot, renderGroundedAnswer } from "../services/ask-grounding.js";
import { validateCommentary } from "../services/commentary-format.js";

const card = {
  innings: { battingTeam: "India" }, total: 21, wickets: 1, overs: "3.0",
  target: null, result: null, runRate: "7.00", requiredRunRate: null,
  extras: { WIDE: 1, NO_BALL: 0, BYE: 0, LEG_BYE: 0 },
  batting: [{ id: "p1", name: "A", runs: 12, balls: 10, fours: 2, sixes: 0, dismissal: null, participated: true }],
  bowling: [{ id: "p2", name: "B", runs: 20, balls: 18, wickets: 1, maidens: 0, wides: 1, noBalls: 0 }],
  current: { striker: "A", nonStriker: "C", bowler: "B", partnership: { runs: 5, balls: 4 } },
};

test("AI selects an intent and answers use only the current snapshot", async () => {
  const snapshot = matchSnapshot(card, [{ seq: 19, runs: 1, extras: 0, isWicket: false }]);
  const provider = { generate: async (_, prompt) => {
    assert.equal(JSON.parse(prompt).snapshot.runs, 21);
    return JSON.stringify({ intent: "score", answer: "India are 999/0" });
  } };
  assert.equal(await answerWithProvider("What is the score?", snapshot, provider), "India are 21/1 after 3.0 overs.");
  assert.equal(renderGroundedAnswer({ ...snapshot, runs: 22 }, { intent: "score" }), "India are 22/1 after 3.0 overs.");
  assert.equal(renderGroundedAnswer(snapshot, { intent: "player_batting", playerId: "missing" }), null);
  assert.equal(renderGroundedAnswer(snapshot, { intent: "unsupported" }), null);
  assert.throws(() => renderGroundedAnswer(snapshot, { intent: "invented" }));
});

test("commentary requires matching delivery facts and rejects contradictory event wording", () => {
  const ball = { matchId: "demo", seq: 1, batter: "A", bowler: "B", runs: 1, extras: 0,
    extraType: null, dismissalType: null, boundary: false, isWicket: false };
  const facts = Object.fromEntries(["batter", "bowler", "runs", "extras", "extraType",
    "dismissalType", "boundary", "isWicket"].map(key => [key, ball[key]]));
  const validate = (text, f = facts) => validateCommentary(JSON.stringify({
    lines: [{ matchId: "demo", seq: 1, text, facts: f }],
  }), [ball], { requireFacts: true });
  assert.equal(validate("A takes a single off B.").size, 1);
  assert.throws(() => validate("A takes a single.", { ...facts, runs: 6 }), /INVALID_BATCH/);
  assert.throws(() => validate("A hits a boundary."), /INVALID_BATCH/);
  assert.throws(() => validate("A loses a wicket."), /INVALID_BATCH/);
  assert.throws(() => validate("A scores six runs."), /INVALID_BATCH/);
});
