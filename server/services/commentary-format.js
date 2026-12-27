
const escapeRegex = value =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const mentions = (text, value) => {
  if (!value) return false;
  return new RegExp(
    `\\b${escapeRegex(value.trim())}\\b`,
    "i"
  ).test(text);
};

const hasAny = (text, patterns) =>
  patterns.some(pattern => pattern.test(text));

function validateDeliveryText(text, ball) {
  const lower = text.toLowerCase();

  // Both player identities must match the actual delivery.
  if (!mentions(text, ball.batter) || !mentions(text, ball.bowler)) {
    return false;
  }

  const total = ball.runs + ball.extras;
  const extraType = ball.extraType;

  // Validate extras.
  if (extraType === "WIDE") {
    if (!hasAny(lower, [
      /\bwide\b/,
      /\bwides\b/
    ])) return false;
  } else if (/\bwide(s)?\b/.test(lower)) {
    return false;
  }

  if (extraType === "NO_BALL") {
    if (!hasAny(lower, [
      /\bno[- ]ball\b/,
      /\bno[- ]balls\b/
    ])) return false;
  } else if (/\bno[- ]ball(s)?\b/.test(lower)) {
    return false;
  }

  if (extraType === "BYE" && !/\bbyes?\b/.test(lower)) {
    return false;
  }

  if (extraType === "LEG_BYE" && !/\bleg[- ]byes?\b/.test(lower)) {
    return false;
  }

  // Validate scoring descriptions.
  const runWords = {
    0: ["dot ball", "no run", "no runs", "scoreless"],
    1: ["single", "1 run", "one run"],
    2: ["2 runs", "two runs", "double"],
    3: ["3 runs", "three runs"],
    4: ["4 runs", "four runs", "boundary"],
    5: ["5 runs", "five runs"],
    6: ["6 runs", "six runs", "maximum"]
  };

  const scoringMentioned = hasAny(lower, [
    /\bdot ball\b/,
    /\bno runs?\b/,
    /\bscoreless\b/,
    /\bsingle\b/,
    /\bdouble\b/,
    /\bmaximum\b/,
    /\bboundary\b/,
    /\b\d+ runs?\b/,
    /\b(one|two|three|four|five|six) runs?\b/
  ]);

  if (scoringMentioned) {
    const allowed = new Set([
      ball.runs,
      ball.extras,
      total
    ]);

    const matchingDescriptions = Object.entries(runWords)
      .filter(([value, phrases]) =>
        allowed.has(Number(value)) &&
        phrases.some(phrase => lower.includes(phrase))
      );

    if (matchingDescriptions.length === 0) {
      return false;
    }

    // Reject contradictory scoring descriptions.
    const mentionedValues = new Set(
      matchingDescriptions.map(([value]) => Number(value))
    );

    if (mentionedValues.size > 1) return false;
  }

  // A zero-run legal delivery must not be described as a scoring shot.
  if (
    ball.isLegal &&
    total === 0 &&
    hasAny(lower, [
      /\bsingle\b/,
      /\bdouble\b/,
      /\bboundary\b/,
      /\bmaximum\b/,
      /\b\d+ runs?\b/
    ])
  ) return false;

  // Validate wickets.
  const dismissalWords = {
    CAUGHT: /\bcaught\b/,
    BOWLED: /\bbowled\b/,
    LBW: /\blbw\b/,
    STUMPED: /\bstumped\b/,
    RUN_OUT: /\brun[- ]out\b/
  };

  const wicketTerms = [
    /\bwicket\b/,
    /\bdismissed\b/,
    /\bcaught\b/,
    /\bbowled out\b/,
    /\blbw\b/,
    /\bstumped\b/,
    /\brun[- ]out\b/
  ];

  if (!ball.isWicket && hasAny(lower, wicketTerms)) {
    return false;
  }

  if (ball.isWicket) {
    const expectedDismissal = dismissalWords[ball.dismissalType];

    if (
      expectedDismissal &&
      !expectedDismissal.test(lower)
    ) return false;
  }

  return true;
}

export function validateCommentary(
  raw,
  balls,
  { requireFacts = false } = {}
) {
  const cleaned = raw.trim().replace(
    /^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$/gi,
    ""
  );

  const parsed = JSON.parse(cleaned);

  if (
    !parsed ||
    !Array.isArray(parsed.lines) ||
    parsed.lines.length !== balls.length
  ) {
    throw new Error("INVALID_BATCH");
  }

  const expected = new Set(
    balls.map(ball => `${ball.matchId}:${ball.seq}`)
  );

  const ballMap = new Map(
    balls.map(ball => [
      `${ball.matchId}:${ball.seq}`,
      ball
    ])
  );

  const lines = new Map();

  for (const line of parsed.lines) {
    if (!line || !Number.isSafeInteger(line.seq)) {
      throw new Error("INVALID_BATCH");
    }

    const key = `${line.matchId}:${line.seq}`;

    if (
      !expected.has(key) ||
      lines.has(key) ||
      typeof line.text !== "string" ||
      !line.text.trim() ||
      line.text.length > 500
    ) {
      throw new Error("INVALID_BATCH");
    }

    const ball = ballMap.get(key);

    if (requireFacts) {
      const fields = [
        "batter",
        "bowler",
        "runs",
        "extras",
        "extraType",
        "dismissalType",
        "boundary",
        "isWicket"
      ];

      if (
        !line.facts ||
        fields.some(field => line.facts[field] !== ball[field])
      ) {
        throw new Error("INVALID_BATCH");
      }

      if (!validateDeliveryText(line.text, ball)) {
        throw new Error("INVALID_BATCH");
      }
    }

    lines.set(key, line.text.trim());
  }

  return lines;
}
