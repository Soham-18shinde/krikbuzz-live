
const hasAny = (text, patterns) =>
  patterns.some((pattern) => pattern.test(text));

function invalidBatch(reason) {
  const error = new Error("INVALID_BATCH");
  error.reason = reason;
  return error;
}

function validateDeliveryText(text, ball) {
  const lower = text.toLowerCase();
  const total = Number(ball.runs) + Number(ball.extras);

  if (ball.extraType !== "WIDE" && /\bwides?\b/.test(lower)) return false;
  if (ball.extraType !== "NO_BALL" && /\bno[- ]balls?\b/.test(lower)) return false;
  if (ball.extraType !== "BYE" && /\bbyes?\b/.test(lower)) return false;
  if (ball.extraType !== "LEG_BYE" && /\bleg[- ]byes?\b/.test(lower)) return false;

  if (
    !ball.boundary &&
    hasAny(lower, [
      /\bboundary\b/,
      /\bfour\b/,
      /\bsix\b/,
      /\bmaximum\b/,
    ])
  ) {
    return false;
  }

  const numberWords = {
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
  };

  const mentionedRuns = [
    ...[...lower.matchAll(/\b(\d+)\s+runs?\b/g)].map(
      (match) => Number(match[1])
    ),
    ...[...lower.matchAll(/\b(one|two|three|four|five|six)\s+runs?\b/g)].map(
      (match) => numberWords[match[1]]
    ),
  ];

  if (mentionedRuns.some((value) => value !== total)) return false;

  if (
    ball.isLegal &&
    total === 0 &&
    hasAny(lower, [
      /\bsingle\b/,
      /\bdouble\b/,
      /\bfour\b/,
      /\bsix\b/,
      /\bboundary\b/,
      /\bmaximum\b/,
    ])
  ) {
    return false;
  }

  if (
    !ball.isWicket &&
    hasAny(lower, [
      /\bwicket\b/,
      /\bdismissed\b/,
      /\bcaught\b/,
      /\blbw\b/,
      /\bstumped\b/,
      /\brun[- ]out\b/,
    ])
  ) {
    return false;
  }

  if (ball.isWicket) {
    const dismissalPatterns = {
      CAUGHT: /\bcaught\b/,
      BOWLED: /\bbowled\b/,
      LBW: /\blbw\b/,
      STUMPED: /\bstumped\b/,
      RUN_OUT: /\brun[- ]out\b/,
    };

    const expected = dismissalPatterns[ball.dismissalType];

    if (expected && !expected.test(lower)) return false;
  }

  return true;
}

export function validateCommentary(raw, balls, { requireFacts = false } = {}) {
  if (typeof raw !== "string" || !Array.isArray(balls)) {
    throw invalidBatch("INVALID_INPUT");
  }

  const cleaned = raw
    .trim()
    .replace(/^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$/gi, "");

  let parsed;

  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw invalidBatch("INVALID_JSON");
  }

  if (
    !parsed ||
    !Array.isArray(parsed.lines) ||
    parsed.lines.length !== balls.length
  ) {
    throw invalidBatch("INVALID_LINES_ARRAY_OR_COUNT");
  }

  const expected = new Set(
    balls.map((ball) => `${ball.matchId}:${ball.seq}`)
  );

  const ballMap = new Map(
    balls.map((ball) => [
      `${ball.matchId}:${ball.seq}`,
      ball,
    ])
  );

  const lines = new Map();

  for (const line of parsed.lines) {
    if (
      !line ||
      !Number.isSafeInteger(line.seq) ||
      typeof line.matchId !== "string" ||
      typeof line.text !== "string" ||
      !line.text.trim() ||
      line.text.length > 500
    ) {
      throw invalidBatch("INVALID_LINE_SCHEMA");
    }

    const key = `${line.matchId}:${line.seq}`;

    if (!expected.has(key) || lines.has(key)) {
      throw invalidBatch("DELIVERY_ID_MISMATCH_OR_DUPLICATE");
    }

    const ball = ballMap.get(key);

    if (requireFacts && !validateDeliveryText(line.text, ball)) {
      throw invalidBatch("DELIVERY_FACT_MISMATCH");
    }

    lines.set(key, line.text.trim());
  }

  if (lines.size !== expected.size) {
    throw invalidBatch("INCOMPLETE_BATCH");
  }

  return lines;
}
