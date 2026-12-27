export const BUCKETS = ["RUNS_0_5", "RUNS_6_10", "RUNS_11_PLUS"];
const publicBuckets = new Map([["0-5", BUCKETS[0]], ["6-10", BUCKETS[1]], ["11+", BUCKETS[2]]]);
export const normalizeBucket = bucket => publicBuckets.get(bucket) ?? bucket;
export function readPredictionInput(body = {}) {
  const { innings, over, inningsNumber, overNumber, bucket } = body;
  return { inningsNumber: innings ?? inningsNumber, overNumber: over ?? overNumber, bucket: normalizeBucket(bucket) };
}
export const getBucket = runs => runs <= 5 ? BUCKETS[0] : runs <= 10 ? BUCKETS[1] : BUCKETS[2];
export const nextEligibleOver = (legalBalls, currentOverStarted) =>
  Math.floor(legalBalls / 6) + (currentOverStarted ? 2 : 1);
export function getPoints(predicted, actual) {
  const p = BUCKETS.indexOf(predicted), a = BUCKETS.indexOf(actual);
  if (p < 0 || a < 0) return 0;
  return p === a ? 10 : Math.abs(p - a) === 1 ? 3 : 0;
}
