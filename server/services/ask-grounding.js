const intents = [
  "score", "wickets", "overs", "top_scorer", "batting", "bowling",
  "bowling_figures", "last_ball", "extras", "partnership", "target",
  "player_batting", "player_bowling", "unsupported",
];

export function matchSnapshot(card, recentBalls) {
  return {
    team: card.innings.battingTeam,
    runs: card.total, wickets: card.wickets, overs: card.overs,
    target: card.target, result: card.result, runRate: card.runRate,
    requiredRunRate: card.requiredRunRate, extras: card.extras,
    batting: card.batting.filter(p => p.participated).map(({ id, name, runs, balls, fours, sixes, dismissal }) =>
      ({ id, name, runs, balls, fours, sixes, dismissal })),
    bowling: card.bowling.map(({ id, name, runs, balls, wickets, maidens, wides, noBalls }) =>
      ({ id, name, runs, balls, wickets, maidens, wides, noBalls })),
    current: card.current && { striker: card.current.striker, nonStriker: card.current.nonStriker,
      bowler: card.current.bowler, partnership: card.current.partnership },
    recentBalls: recentBalls.map(({ seq, batter, bowler, runs, extras, extraType, dismissalType, isWicket }) =>
      ({ seq, batter, bowler, runs, extras, extraType, dismissalType, isWicket })),
  };
}

export function renderGroundedAnswer(snapshot, selection) {
  const { intent, playerId } = selection ?? {};
  if (!intents.includes(intent)) throw new Error("INVALID_SELECTION");
  const s = snapshot;
  switch (intent) {
    case "score": return `${s.team} are ${s.runs}/${s.wickets} after ${s.overs} overs.`;
    case "wickets": return `${s.wickets} wickets have fallen in this innings.`;
    case "overs": return `${s.overs} overs have been bowled.`;
    case "top_scorer": {
      if (!s.batting.length) return "No batting figures are recorded yet.";
      const high = Math.max(...s.batting.map(p => p.runs));
      return `${s.batting.filter(p => p.runs === high).map(p => p.name).join(" and ")}: ${high} runs.`;
    }
    case "batting": return s.current
      ? `${s.current.striker} is on strike, with ${s.current.nonStriker} at the other end.`
      : "The innings is complete.";
    case "bowling": return s.current ? `The next bowler is ${s.current.bowler}.` : "The innings is complete.";
    case "bowling_figures": return s.bowling.map(p => `${p.name}: ${p.wickets}/${p.runs} from ${p.balls} legal balls`).join("; ") || "No bowling figures are recorded yet.";
    case "last_ball": {
      const b = s.recentBalls[0];
      return b ? `The last delivery added ${b.runs + b.extras} runs${b.isWicket ? " and a wicket" : ""}.` : "No deliveries have been recorded.";
    }
    case "extras": return Object.entries(s.extras).map(([type, runs]) => `${type}: ${runs}`).join(", ");
    case "partnership": return s.current
      ? `The current partnership is ${s.current.partnership.runs} runs from ${s.current.partnership.balls} legal balls.`
      : "There is no current partnership.";
    case "target": return s.target ? `The target is ${s.target} runs.` : "No chase target is recorded for this innings.";
    case "player_batting": {
      const p = s.batting.find(p => p.id === playerId);
      return p ? `${p.name}: ${p.runs} runs from ${p.balls} balls, ${p.fours} fours and ${p.sixes} sixes.` : null;
    }
    case "player_bowling": {
      const p = s.bowling.find(p => p.id === playerId);
      return p ? `${p.name}: ${p.wickets}/${p.runs} from ${p.balls} legal balls.` : null;
    }
    default: return null;
  }
}

export async function answerWithProvider(question, snapshot, provider) {
  const raw = await provider.generate(
    `Select the single supported match question intent from ${intents.join(", ")}. Use only the supplied snapshot to identify players. Return JSON {"intent":"...","playerId":null}. For player_batting or player_bowling include the matching player ID. Use unsupported for questions that cannot be answered from the snapshot.`,
    JSON.stringify({ question, snapshot }), undefined, { json: true }
  );
  return renderGroundedAnswer(snapshot, JSON.parse(raw));
}
