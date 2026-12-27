// The model selects and orders verified statements. It cannot add match facts.
export function summaryFacts(card) {
  if (!card.available || !card.innings.completed) throw new Error("SUMMARY_UNAVAILABLE");
  const facts = { score: `${card.innings.battingTeam} finished on ${card.total}/${card.wickets} in ${card.overs} overs.` };
  const batters = card.batting.filter(p => p.participated && (p.balls > 0 || p.runs > 0)).sort((a, b) => b.runs - a.runs);
  if (batters.length) {
    const leaders = batters.filter(p => p.runs === batters[0].runs);
    const leader = leaders[0];
    facts.batting = `${leader.name} scored ${leader.runs} from ${leader.balls} balls${leaders.length > 1 ? `, level with ${leaders.length - 1} other batter${leaders.length > 2 ? "s" : ""}` : ""}.`;
  }
  const bowlers = [...card.bowling].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs);
  if (bowlers.length) {
    const b = bowlers[0];
    facts.bowling = `${b.name} took ${b.wickets} wickets for ${b.runs} runs in ${b.overs} overs.`;
  }
  const stands = [...card.partnerships].filter(p => p.runs > 0).sort((a, b) => b.runs - a.runs);
  if (stands.length) facts.partnership = `The largest recorded partnership was ${stands[0].runs} runs from ${stands[0].balls} legal balls.`;
  if (card.result) facts.result = `${card.result}.`;
  return facts;
}

export function renderSummary(raw, facts) {
  let highlights;
  try { ({ highlights } = JSON.parse(raw)); } catch { throw new Error("INVALID_BATCH"); }
  const required = ["score", ...["batting", "bowling"].filter(key => facts[key])];
  if (!Array.isArray(highlights) || highlights.length > 5 || highlights[0] !== "score" ||
      new Set(highlights).size !== highlights.length || required.some(key => !highlights.includes(key)) ||
      highlights.some(key => typeof key !== "string" || !Object.hasOwn(facts, key))) throw new Error("INVALID_BATCH");
  return highlights.map(key => facts[key]).join(" ");
}
