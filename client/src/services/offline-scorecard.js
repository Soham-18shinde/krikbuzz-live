const prefix = "krikbuzz_public_match:";
const cardPrefix = "krikbuzz_public_scorecard:";

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Storage may be unavailable. */ }
}

export function savePublicMatch(match) {
  const { id, teamA, teamB, status, venue, innings, squad, initialSince, scorecardInnings } = match;
  write(prefix + id, { savedAt: new Date().toISOString(), data: {
    id, teamA, teamB, status, venue, innings, squad, initialSince, scorecardInnings,
  } });
}
export const cachedMatch = id => read(prefix + id);
export function savePublicScorecard(id, cycle, number, card) {
  if (card.available) write(`${cardPrefix}${id}:${cycle}:${number}`, {
    savedAt: new Date().toISOString(), data: card,
  });
}
export const cachedScorecard = (id, cycle, number) => read(`${cardPrefix}${id}:${cycle}:${number}`);
