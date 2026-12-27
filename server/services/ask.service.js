import prisma from "../config/db.js";
import { getScorecard } from "./scorecard.service.js";
import { configuredProviders } from "./llm-provider.js";
import { answerWithProvider, matchSnapshot } from "./ask-grounding.js";

const fallback = { answer: "I can answer questions about the recorded score, wickets, overs, current batters, top scorer and bowling figures.", grounded: true };
let requests = [];
let inFlight = 0;

export async function askMatchQuestion(matchId, question) {
  if (typeof question !== "string" || !question.trim() || question.length > 300) throw new Error("INVALID_QUESTION");
  const provider = configuredProviders()[0];
  const now = Date.now();
  requests = requests.filter(time => now - time < 60000);
  if (!provider || requests.length >= 10 || inFlight >= 2) return answerKnownQuestion(matchId, question);

  let card;
  try { card = await getScorecard(matchId); }
  catch (error) {
    if (error.message === "INNINGS_NOT_FOUND") return answerKnownQuestion(matchId, question);
    throw error;
  }
  if (!card.available) return answerKnownQuestion(matchId, question);
  const recent = await prisma.ball.findMany({
    where: { inningsId: card.innings.id }, orderBy: { seq: "desc" }, take: 12,
  });
  // Reserve after the database reads so concurrent callers cannot exceed the limit.
  const reservedAt = Date.now();
  requests = requests.filter(time => reservedAt - time < 60000);
  if (requests.length >= 10 || inFlight >= 2) return answerKnownQuestion(matchId, question);
  requests.push(reservedAt);
  inFlight++;
  try {
    const answer = await answerWithProvider(question.trim(), matchSnapshot(card, recent), provider);
    return answer ? { answer, grounded: true } : fallback;
  } catch {
    return answerKnownQuestion(matchId, question);
  } finally {
    inFlight--;
  }
}

async function answerKnownQuestion(matchId, question) {
  if (typeof question !== "string" || !question.trim() || question.length > 300) throw new Error("INVALID_QUESTION");
  const match = await prisma.match.findUnique({ where: { id: matchId }, include: {
    innings: { orderBy: [{ cycle: "asc" }, { number: "asc" }] },
  } });
  if (!match) throw new Error("MATCH_NOT_FOUND");
  const q = question.toLowerCase().trim().replace(/[?!.]+$/g, "");
  const i = match.innings.at(-1);
  const answer = text => ({ answer: text, grounded: true });
  if (!i) return fallback;
  for (const team of [match.teamA, match.teamB]) {
    const name = team.toLowerCase();
    if ([`what is ${name} score`, `what is ${name}'s score`, `how many runs did ${name} score`,
      `${name} score`].includes(q)) {
      const teamInnings = match.innings.find(x => x.cycle === i.cycle && x.battingTeam === team);
      return teamInnings ? answer(`${team} are ${teamInnings.runs}/${teamInnings.wickets} in this match cycle.`)
        : answer(`${team} have not batted in this match cycle yet.`);
    }
  }
  if (/^(what('?s| is) (the )?(current |team |total )?score|current score|how many runs (have been scored|are on the board))$/.test(q)) {
    return answer(`${i.battingTeam} are ${i.runs}/${i.wickets} after ${Math.floor(i.legalBalls / 6)}.${i.legalBalls % 6} overs.`);
  }
  if (/^(how many wickets (have fallen|are down)|wickets fallen)$/.test(q)) return answer(`${i.wickets} wickets have fallen in this innings.`);
  if (/^(how many overs (have been played|are complete)|current overs)$/.test(q)) return answer(`${Math.floor(i.legalBalls / 6)}.${i.legalBalls % 6} overs have been bowled.`);
  if (/^(what happened on the last (ball|delivery)|last ball)$/.test(q)) {
    const ball = await prisma.ball.findFirst({ where: { matchId }, orderBy: { seq: "desc" } });
    return ball ? answer(`The last delivery added ${ball.runs + ball.extras} runs${ball.isWicket ? " and a wicket" : ""}.`) : answer("No deliveries have been recorded.");
  }
  if (!/^(who is (the )?top scorer|top scorer|who is batting|current batters|current batter|who is bowling|current bowler|bowling figures|who has the most wickets)$/.test(q)) return fallback;
  const card = await getScorecard(matchId, i.cycle, i.number);
  if (!card.available) return fallback;
  if (q.includes("top scorer")) {
    const played = card.batting.filter(b => b.participated);
    if (!played.length) return fallback;
    const high = Math.max(...played.map(b => b.runs));
    return answer(`${played.filter(b => b.runs === high).map(b => b.name).join(" and ")}: ${high} runs.`);
  }
  if (q.includes("batting") || q.includes("batter")) return card.current
    ? answer(`${card.current.striker} is on strike, with ${card.current.nonStriker} at the other end.`) : answer("The innings is complete.");
  if (q.includes("bowling") || q.includes("bowler")) {
    if (q.includes("figures")) return answer(card.bowling.map(b => `${b.name}: ${b.wickets}/${b.runs} in ${b.overs} overs`).join("; ") || "No bowling figures yet.");
    return card.current ? answer(`The next bowler is ${card.current.bowler}.`) : answer("The innings is complete.");
  }
  if (!card.bowling.length) return fallback;
  const high = Math.max(...card.bowling.map(b => b.wickets));
  return answer(`${card.bowling.filter(b => b.wickets === high).map(b => b.name).join(" and ")}: ${high} wickets.`);
}
