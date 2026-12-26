// A scorecard is a projection of recorded deliveries and the selected XI.
export function createInningsState(squad, battingTeam, bowlingTeam, maxOvers = 20, target = null) {
  const ordered = team => squad.filter(p => p.team === team && p.playingXI)
    .sort((a, b) => a.battingOrder - b.battingOrder);
  const batting = ordered(battingTeam);
  const bowlingXI = ordered(bowlingTeam);
  const bowling = bowlingXI.filter(p => p.bowlingOrder != null).sort((a, b) => a.bowlingOrder - b.bowlingOrder);
  if (batting.length !== 11 || bowlingXI.length !== 11 || bowling.length < 5) throw new Error("INCOMPLETE_XI");
  const state = {
    batting, bowling, striker: batting[0].playerId, nonStriker: batting[1].playerId,
    nextBatter: 2, runs: 0, wickets: 0, legalBalls: 0, maxOvers, target, completed: false,
    battingStats: Object.fromEntries(batting.map(p => [p.playerId, {
      name: p.player.name, runs: 0, balls: 0, fours: 0, sixes: 0, dismissal: null, participated: false,
    }])),
    bowlingStats: {}, extras: { WIDE: 0, NO_BALL: 0, BYE: 0, LEG_BYE: 0 },
    fall: [], partnerships: [], partnership: { runs: 0, balls: 0 },
    overConceded: {}, overBowler: {},
  };
  state.battingStats[state.striker].participated = true;
  state.battingStats[state.nonStriker].participated = true;
  return state;
}

export const currentBowler = s => s.bowling[Math.floor(s.legalBalls / 6) % 5].playerId;
export const overs = balls => `${Math.floor(balls / 6)}.${balls % 6}`;

// A demo cycle is one T20 match. The next cycle starts only after its chase.
export function nextDemoInnings(innings) {
  if (!innings.completed) throw new Error("INNINGS_NOT_COMPLETE");
  return innings.number === 1
    ? { cycle: innings.cycle, number: 2, battingTeam: innings.bowlingTeam, bowlingTeam: innings.battingTeam }
    : { cycle: innings.cycle + 1, number: 1, battingTeam: "India", bowlingTeam: "Australia" };
}

export function applyDelivery(s, event) {
  if (s.completed || !s.striker || !s.nonStriker) throw new Error("INNINGS_COMPLETE");
  const striker = s.striker, nonStriker = s.nonStriker, bowler = currentBowler(s);
  const { runs = 0, extras = 0, extraType = null, nonBatExtraType = null, dismissalType = null, boundary = false } = event;
  const legal = extraType !== "WIDE" && extraType !== "NO_BALL";
  const wicket = Boolean(dismissalType);
  const dismissed = wicket ? (event.dismissedId || (event.dismissedEnd === "NON_STRIKER" ? nonStriker : striker)) : null;
  if (!Number.isInteger(runs) || !Number.isInteger(extras) || runs < 0 || extras < 0 ||
      ![null, "WIDE", "NO_BALL", "BYE", "LEG_BYE"].includes(extraType) ||
      (extraType === null && extras !== 0) || (extraType && extras < 1) ||
      (extraType === "WIDE" && runs !== 0) ||
      (["BYE", "LEG_BYE"].includes(extraType) && runs !== 0) ||
      (nonBatExtraType !== null && (extraType !== "NO_BALL" || !["BYE", "LEG_BYE"].includes(nonBatExtraType) || extras < 2 || runs !== 0)) ||
      (extraType === "NO_BALL" && extras !== 1 && !nonBatExtraType) ||
      (event.isWicket !== undefined && event.isWicket !== wicket) ||
      (event.isLegal !== undefined && event.isLegal !== legal) ||
      (wicket && !["BOWLED", "CAUGHT", "LBW", "STUMPED", "RUN_OUT", "HIT_WICKET"].includes(dismissalType)) ||
      (boundary && ![4, 6].includes(runs)) ||
      (wicket && ![striker, nonStriker].includes(dismissed)) ||
      (wicket && dismissed !== striker && dismissalType !== "RUN_OUT") ||
      (!legal && wicket && dismissalType !== "RUN_OUT" &&
        !(extraType === "WIDE" && ["STUMPED", "HIT_WICKET"].includes(dismissalType))) ||
      (wicket && dismissalType !== "RUN_OUT" && (runs || extras > (extraType === "WIDE" ? 1 : 0)))) {
    throw new Error("INVALID_CRICKET_DELIVERY");
  }
  const over = Math.floor(s.legalBalls / 6);
  const total = runs + extras;
  const conceded = runs + (extraType === "WIDE" ? extras : extraType === "NO_BALL" ? 1 : 0);
  const batter = s.battingStats[striker];
  batter.participated = true;
  s.battingStats[nonStriker].participated = true;
  batter.runs += runs;
  if (legal) batter.balls++;
  if (boundary && runs === 4) batter.fours++;
  if (boundary && runs === 6) batter.sixes++;
  const bowling = s.bowlingStats[bowler] ||= {
    name: s.bowling.find(p => p.playerId === bowler).player.name,
    balls: 0, runs: 0, wickets: 0, maidens: 0, wides: 0, noBalls: 0,
  };
  bowling.balls += Number(legal);
  bowling.runs += conceded;
  if (extraType === "WIDE") bowling.wides += extras;
  if (extraType === "NO_BALL") bowling.noBalls++;
  if (wicket && dismissalType !== "RUN_OUT") bowling.wickets++;
  s.overConceded[over] = (s.overConceded[over] || 0) + conceded;
  s.overBowler[over] = bowler;
  if (extraType === "NO_BALL") {
    s.extras.NO_BALL++;
    if (nonBatExtraType) s.extras[nonBatExtraType] += extras - 1;
  } else if (extraType) s.extras[extraType] += extras;
  s.runs += total;
  s.legalBalls += Number(legal);
  s.partnership.runs += total;
  s.partnership.balls += Number(legal);
  const result = { strikerId: striker, nonStrikerId: nonStriker, bowlerId: bowler,
    dismissedId: dismissed, runs, extras, extraType, nonBatExtraType, dismissalType, boundary,
    isLegal: legal, isWicket: wicket,
    batter: s.battingStats[striker].name, bowler: bowling.name };
  // The automatic penalty on a wide or no-ball does not change ends.
  const completedRuns = runs + (extraType === "WIDE" || extraType === "NO_BALL" ? extras - 1 : extras);
  if (completedRuns % 2) [s.striker, s.nonStriker] = [s.nonStriker, s.striker];
  if (wicket) {
    s.wickets++;
    s.battingStats[dismissed].dismissal = dismissalType;
    s.fall.push({ score: s.runs, wicket: s.wickets, overs: overs(s.legalBalls), playerId: dismissed });
    s.partnerships.push({ ...s.partnership, endedAt: s.wickets });
    s.partnership = { runs: 0, balls: 0 };
    if (s.wickets < 10) {
      const incoming = s.batting[s.nextBatter++].playerId;
      s.battingStats[incoming].participated = true;
      if (s.striker === dismissed) s.striker = incoming;
      else s.nonStriker = incoming;
    }
  }
  if (legal && s.legalBalls % 6 === 0) {
    if (s.overConceded[over] === 0) bowling.maidens++;
    [s.striker, s.nonStriker] = [s.nonStriker, s.striker];
  }
  s.completed = s.wickets >= 10 || s.legalBalls >= s.maxOvers * 6 ||
    (s.target !== null && s.runs >= s.target);
  return result;
}

export function replayInnings(squad, innings, balls, target = null) {
  const state = createInningsState(squad, innings.battingTeam, innings.bowlingTeam, innings.maxOvers, target);
  for (const ball of balls) {
    if (!ball.strikerId || ball.strikerId !== state.striker ||
        ball.nonStrikerId !== state.nonStriker || ball.bowlerId !== currentBowler(state)) {
      throw new Error("INCOMPLETE_SCORECARD");
    }
    applyDelivery(state, ball);
  }
  return state;
}
