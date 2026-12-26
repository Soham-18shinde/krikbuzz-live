export function validateCommentary(raw, balls) {
  const cleaned = raw.trim().replace(/^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$/gi, "");
  const parsed = JSON.parse(cleaned);
  if (!Array.isArray(parsed.lines) || parsed.lines.length !== balls.length) throw new Error("INVALID_BATCH");
  const expected = new Set(balls.map(b => `${b.matchId}:${b.seq}`));
  const lines = new Map();
  for (const line of parsed.lines) {
    const key = `${line.matchId}:${line.seq}`;
    if (!expected.has(key) || lines.has(key) || typeof line.text !== "string" ||
        !line.text.trim() || line.text.length > 500) throw new Error("INVALID_BATCH");
    lines.set(key, line.text.trim());
  }
  return lines;
}
