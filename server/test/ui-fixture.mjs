// Local UI fixture only. No database or external AI services are used.
import express from "express";
import cors from "cors";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { attachWebSocketServer, broadcastBall } from "../services/websocket.service.js";
import { createInningsState, applyDelivery, currentBowler, overs, nextDemoInnings } from "../services/cricket-engine.js";

const squad = ["India", "Australia"].flatMap(team => Array.from({ length: 11 }, (_, i) => ({
  team, playerId: `${team}-${i}`, player: { name: `${team} player ${i + 1}` },
  playingXI: true, battingOrder: i + 1, bowlingOrder: i >= 6 ? i - 5 : null,
})));
const match = { id: "fixture", teamA: "India", teamB: "Australia", status: "LIVE", squad, innings: [], initialSince: 0 };
const balls = [];
let state;
function startInnings(details) {
  const innings = { id: `innings-${match.innings.length + 1}`, maxOvers: 1, ...details,
    runs: 0, wickets: 0, legalBalls: 0, completed: false };
  match.innings.push(innings);
  state = createInningsState(squad, innings.battingTeam, innings.bowlingTeam, 1);
}
startInnings({ cycle: 1, number: 1, battingTeam: "India", bowlingTeam: "Australia" });
function tick() {
  let innings = match.innings.at(-1);
  if (innings.completed) {
    startInnings(nextDemoInnings(innings));
    innings = match.innings.at(-1);
  }
  const overNumber = Math.floor(state.legalBalls / 6), ballNumber = state.legalBalls % 6 + 1;
  const data = applyDelivery(state, { runs: balls.length % 5, boundary: balls.length % 5 === 4 });
  const ball = { ...data, matchId: match.id, inningsId: innings.id, seq: balls.length + 1, overNumber, ballNumber };
  balls.push(ball);
  Object.assign(innings, { runs: state.runs, wickets: state.wickets, legalBalls: state.legalBalls, completed: state.completed });
  broadcastBall(ball);
}
function scorecard() {
  const innings = match.innings.at(-1);
  const names = Object.fromEntries(squad.map(p => [p.playerId, p.player.name]));
  return { available: true, innings, total: state.runs, wickets: state.wickets, overs: overs(state.legalBalls),
    runRate: state.legalBalls ? (state.runs * 6 / state.legalBalls).toFixed(2) : "—",
    batting: Object.entries(state.battingStats).map(([id, p]) => ({ id, ...p, strikeRate: p.balls ? (p.runs * 100 / p.balls).toFixed(2) : "—" })),
    bowling: Object.entries(state.bowlingStats).map(([id, p]) => ({ id, ...p, overs: overs(p.balls), economy: p.balls ? (p.runs * 6 / p.balls).toFixed(2) : "—" })),
    extras: state.extras, fall: [], partnerships: [state.partnership], target: null,
    current: state.completed ? null : { striker: names[state.striker], nonStriker: names[state.nonStriker],
      bowler: names[currentBowler(state)], partnership: state.partnership } };
}
const app = express();
app.use(cors());
app.get("/api/matches", (_, res) => res.json([match]));
app.get("/api/matches/fixture", (_, res) => res.json(match));
app.get("/api/matches/fixture/balls", (req, res) => res.json({ balls: balls.filter(b => b.seq > Number(req.query.since || 0)) }));
app.get("/api/matches/fixture/scorecard", (_, res) => res.json(scorecard()));
app.get("/api/matches/fixture/commentary", (_, res) => res.json({ commentary: [] }));
app.get("/api/matches/fixture/chat", (_, res) => res.json({ messages: [] }));
app.get("/api/matches/fixture/leaderboard", (_, res) => res.json({ leaderboard: [] }));
const server = createServer(app);
const wss = attachWebSocketServer(server, { getHistory: async (id, since) => balls.filter(b => b.matchId === id && b.seq > since) });
server.listen(5128, "127.0.0.1", () => console.log("UI fixture ready at http://127.0.0.1:5188/match/fixture"));
const timer = setInterval(tick, 3000);
const vite = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", "5188", "--strictPort"], {
  cwd: fileURLToPath(new URL("../../client", import.meta.url)),
  env: { ...process.env, VITE_API_URL: "http://127.0.0.1:5128/api", VITE_WS_URL: "ws://127.0.0.1:5128" },
  stdio: "ignore",
});
function stop() {
  clearInterval(timer);
  vite.kill();
  for (const client of wss.clients) client.terminate();
  wss.close();
  server.close();
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
