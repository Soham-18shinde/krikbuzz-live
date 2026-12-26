export function commentaryRetry(error, attempts, intervalMs, random = Math.random) {
  const code = typeof error?.code === "string" && /^HTTP_\d{3}$/.test(error.code)
    ? error.code : error?.name === "TimeoutError" || error?.name === "AbortError"
      ? "TIMEOUT" : error instanceof SyntaxError || error?.message === "INVALID_BATCH"
        ? "INVALID_BATCH" : "PROVIDER_ERROR";
  const permanent = ["HTTP_400", "HTTP_401", "HTTP_402", "HTTP_403", "HTTP_404"].includes(code);
  const base = Math.max(1000, intervalMs, code === "HTTP_429" ? 60000 : 0);
  const exponential = Math.min(3600000, base * 2 ** Math.min(Math.max(attempts - 1, 0), 10));
  const jittered = Math.min(3600000, Math.round(exponential * (1 + random() * 0.2)));
  const retryAfter = Number.isFinite(error?.retryAfter) ? Math.max(0, error.retryAfter) : 0;
  return {
    code,
    delay: Math.max(permanent ? 3600000 : jittered, retryAfter),
    blockProvider: permanent || code === "HTTP_429",
    failed: code === "INVALID_BATCH" && attempts >= 3,
  };
}
