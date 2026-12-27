
export function commentaryRetry(
  error,
  attempts,
  intervalMs,
  random = Math.random
) {
  const code =
    typeof error?.code === "string" &&
    /^HTTP_\d{3}$/.test(error.code)
      ? error.code
      : error?.name === "TimeoutError" ||
          error?.name === "AbortError"
        ? "TIMEOUT"
        : error instanceof SyntaxError ||
            error?.message === "INVALID_BATCH"
          ? "INVALID_BATCH"
          : "PROVIDER_ERROR";

  const permanent = [
    "HTTP_400",
    "HTTP_401",
    "HTTP_402",
    "HTTP_403",
    "HTTP_404",
  ].includes(code);

  const base = Math.max(
    1000,
    intervalMs,
    code === "HTTP_429" || code === "HTTP_503"
      ? 60000
      : 0
  );

  const exponent = Math.min(
    Math.max(attempts - 1, 0),
    8
  );

  const exponential = Math.min(
    1800000,
    base * 2 ** exponent
  );

  const jittered = Math.round(
    exponential * (1 + random() * 0.2)
  );

  const retryAfter = Number.isFinite(error?.retryAfter)
    ? Math.max(0, error.retryAfter)
    : 0;

  const delay = Math.max(
    permanent ? 3600000 : jittered,
    retryAfter
  );

  return {
    code,
    delay,
    blockProvider:
      permanent ||
      code === "HTTP_429" ||
      code === "HTTP_503",
    failed:
      code === "INVALID_BATCH" && attempts >= 3,
  };
}
