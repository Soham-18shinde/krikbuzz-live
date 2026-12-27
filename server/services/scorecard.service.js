import prisma from "../config/db.js";
import { currentBowler, overs, replayInnings } from "./cricket-engine.js";

export async function getScorecard(matchId, cycle, number) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: { squad: { include: { player: true } } },
  });
  if (!match) throw new Error("MATCH_NOT_FOUND");
  const latest = await prisma.innings.findFirst({ where: { matchId }, orderBy: [{ cycle: "desc" }, { number: "desc" }] });
  const innings = latest && await prisma.innings.findFirst({
    where: { matchId, cycle: cycle ?? latest.cycle, number: number ?? latest.number },
  });
  if (!innings) throw new Error("INNINGS_NOT_FOUND");
  const balls = await prisma.ball.findMany({ where: { inningsId: innings.id }, orderBy: { seq: "asc" } });
  const first = innings.number === 2 ? await prisma.innings.findFirst({
    where: { matchId, cycle: innings.cycle, number: 1 },
  }) : null;
  const target = innings.number === 2 && first?.completed ? first.runs + 1 : null;
  const available = match.squad.filter(p => p.playingXI).length === 22;
  if (!available) return { innings, available: false, reason: "Detailed player records were not recorded for this match." };
  const summary = innings.completed ? await prisma.inningsSummary.findUnique({
    where: { inningsId: innings.id }, select: { status: true, text: true },
  }) : null;
  const state = replayInnings(match.squad, innings, balls, target);
  const names = Object.fromEntries(match.squad.map(p => [p.playerId, p.player.name]));
  const batting = state.batting.map(p => ({
    id: p.playerId, ...state.battingStats[p.playerId],
    strikeRate: state.battingStats[p.playerId].balls
      ? (100 * state.battingStats[p.playerId].runs / state.battingStats[p.playerId].balls).toFixed(2) : "—",
  }));
  const bowling = Object.entries(state.bowlingStats).map(([id, b]) => ({
    id, ...b, overs: overs(b.balls), economy: b.balls ? (b.runs * 6 / b.balls).toFixed(2) : "—",
  }));
  let result = null;
  if (innings.number === 2 && state.completed && first) {
    result = state.runs >= target ? `${innings.battingTeam} won by ${10 - state.wickets} wickets`
      : state.runs === first.runs ? "Match tied" : `${first.battingTeam} won by ${first.runs - state.runs} runs`;
  }
  return {
    available: true, innings, batting, bowling, extras: state.extras, total: state.runs,
    wickets: state.wickets, overs: overs(state.legalBalls), target, result, summary,
    runRate: state.legalBalls ? (state.runs * 6 / state.legalBalls).toFixed(2) : "—",
    requiredRunRate: target && !state.completed && state.legalBalls < innings.maxOvers * 6
      ? (Math.max(0, target - state.runs) * 6 / (innings.maxOvers * 6 - state.legalBalls)).toFixed(2) : null,
    fall: state.fall.map(f => ({ ...f, name: names[f.playerId] })),
    partnerships: [...state.partnerships, ...(!state.completed || state.partnership.balls || state.partnership.runs ? [state.partnership] : [])],
    current: state.completed ? null : {
      striker: names[state.striker], nonStriker: names[state.nonStriker],
      bowler: names[currentBowler(state)],
      partnership: state.partnership,
    },
  };
}
