import test from "node:test";
import assert from "node:assert/strict";
import { summaryFacts, renderSummary } from "../services/innings-summary.js";

test("summary selects only recorded innings facts", () => {
  const card = { available: true, innings: { completed: true, battingTeam: "India" },
    total: 12, wickets: 1, overs: "2.0", result: null,
    batting: [{ name: "Batter", participated: true, runs: 8, balls: 5 }],
    bowling: [{ name: "Bowler", wickets: 1, runs: 12, overs: "2.0" }],
    partnerships: [{ runs: 8, balls: 6 }, { runs: 4, balls: 6 }] };
  const facts = summaryFacts(card);
  assert.match(renderSummary('{"highlights":["score","batting","bowling","partnership"]}', facts), /India finished on 12\/1/);
  assert.throws(() => renderSummary('{"highlights":["score","invented"]}', facts));
  assert.throws(() => renderSummary('{"highlights":["score","score"]}', facts));
  assert.throws(() => summaryFacts({ ...card, innings: { completed: false } }), /SUMMARY_UNAVAILABLE/);
});
