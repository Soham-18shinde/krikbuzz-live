export const BUCKETS = ["RUNS_0_5", "RUNS_6_10", "RUNS_11_PLUS"];
export const getBucket = runs => runs <= 5 ? BUCKETS[0] : runs <= 10 ? BUCKETS[1] : BUCKETS[2];
export function getPoints(predicted, actual) {
  const p = BUCKETS.indexOf(predicted), a = BUCKETS.indexOf(actual);
  if (p < 0 || a < 0) return 0;
  return p === a ? 10 : Math.abs(p - a) === 1 ? 3 : 0;
}
