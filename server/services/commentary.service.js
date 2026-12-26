import prisma from "../config/db.js";
import { configuredProviders } from "./llm-provider.js";
import { validateCommentary } from "./commentary-format.js";
import { commentaryRetry } from "./commentary-retry.js";

const positive = (value, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};
const interval = () => Math.max(1000, 60000 / positive(process.env.COMMENTARY_RPM, 2),
  positive(process.env.COMMENTARY_INTERVAL_MS, 30000));
const daily = () => Math.floor(positive(process.env.COMMENTARY_DAILY_LIMIT, 1000));

async function claim(providers) {
  return prisma.$transaction(async tx => {
    // Serialize claims across workers, including provider quota reservations.
    const [{ now }] = await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('commentary-worker')::bigint)::text, clock_timestamp() AS now`;
    await tx.commentary.updateMany({
      where: { status: "PROCESSING", lockedAt: { lt: new Date(now.getTime() - 120000) } },
      data: { status: "PENDING", lockedAt: null, nextAttemptAt: now, errorCode: "LEASE_EXPIRED" },
    });
    const global = await tx.providerUsage.findUnique({ where: { id: "commentary:global" } });
    if (global?.lastRequestAt && now - global.lastRequestAt < interval()) {
      return { waitMs: Math.max(50, interval() - (now - global.lastRequestAt) + 50) };
    }
    const jobs = await tx.commentary.findMany({
      where: { status: "PENDING", nextAttemptAt: { lte: now } },
      include: { ball: { include: { innings: true } } }, orderBy: { createdAt: "asc" }, take: 10,
    });
    if (!jobs.length) return { waitMs: 2000 };
    // Allow a short window to collect a batch, but never wait for a full batch.
    if (jobs.length < 10 && now - jobs[0].createdAt < 15000) {
      return { waitMs: Math.max(50, 15000 - (now - jobs[0].createdAt)) };
    }
    for (const provider of providers) {
      const id = `commentary:${provider.name}`;
      const usage = await tx.providerUsage.findUnique({ where: { id } });
      if (usage?.blockedUntil && usage.blockedUntil > now) continue;
      const dayId = `${id}:${now.toISOString().slice(0, 10)}`;
      const day = await tx.providerUsage.findUnique({ where: { id: dayId } });
      if ((day?.requests ?? 0) >= daily()) continue;
      await tx.providerUsage.upsert({ where: { id: dayId }, create: { id: dayId, requests: 1 }, update: { requests: { increment: 1 } } });
      await tx.providerUsage.upsert({ where: { id: "commentary:global" }, create: { id: "commentary:global", lastRequestAt: now }, update: { lastRequestAt: now } });
      await tx.commentary.updateMany({ where: { id: { in: jobs.map(j => j.id) }, status: "PENDING" },
        data: { status: "PROCESSING", lockedAt: now, attempts: { increment: 1 } } });
      return { provider, jobs, lockedAt: now };
    }
    return { waitMs: 30000 };
  }, { timeout: 15000, maxWait: 10000 });
}

export async function processCommentaryBatch(providers = configuredProviders()) {
  if (!providers.length) return;
  const batch = await claim(providers);
  if (!batch || batch.waitMs) return batch;
  const reservedAt = Date.now();
  const { provider, jobs, lockedAt } = batch;
  let lines;
  try {
    const balls = jobs.map(j => j.ball);
    const prompt = JSON.stringify(balls.map(b => ({
      matchId: b.matchId, seq: b.seq, battingTeam: b.innings.battingTeam,
      batter: b.batter, bowler: b.bowler, runs: b.runs, extras: b.extras,
      extraType: b.extraType, dismissal: b.dismissalType, boundary: b.boundary,
    })));
    const raw = await provider.generate(
      'Write one concise cricket commentary line per supplied ball. Use only supplied facts. Return JSON {"lines":[{"matchId":"...","seq":1,"text":"..."}]}. Include every ball exactly once.',
      prompt, undefined, { json: true }
    );
    lines = validateCommentary(raw, balls);
  } catch (error) {
    const now = Date.now();
    const policies = jobs.map(j => commentaryRetry(error, j.attempts + 1, interval()));
    const policy = policies.reduce((a, b) => a.delay > b.delay ? a : b);
    if (policy.blockProvider) {
      const id = `commentary:${provider.name}`;
      const blockedUntil = new Date(now + policy.delay);
      await prisma.providerUsage.upsert({ where: { id }, create: { id, blockedUntil }, update: { blockedUntil } });
    }
    await prisma.$transaction(jobs.map((j, i) => {
      const p = policies[i];
      return prisma.commentary.updateMany({ where: { id: j.id, status: "PROCESSING", lockedAt },
        data: { status: p.failed ? "FAILED" : "PENDING", lockedAt: null, errorCode: p.code,
          nextAttemptAt: new Date(now + p.delay) } });
    }));
    console.warn("Commentary batch deferred.", provider.name, policy.code, jobs.length);
    return { waitMs: Math.max(50, interval() - (Date.now() - reservedAt)) };
  }
  // Only the owner of the current lease may publish. If this write fails, the
  // lease expires and another worker can recover the jobs.
  await prisma.$transaction(jobs.map(j => prisma.commentary.updateMany({
    where: { id: j.id, status: "PROCESSING", lockedAt },
    data: { text: lines.get(`${j.ball.matchId}:${j.ball.seq}`), status: "GENERATED", lockedAt: null, errorCode: null },
  })));
  return { waitMs: Math.max(50, interval() - (Date.now() - reservedAt)) };
}

let timer = null;
let running = false;
let generation = 0;
let active = false;
export function startCommentaryWorker() {
  if (active) return;
  if (process.env.COMMENTARY_WORKER_ENABLED === "false") {
    console.warn("Commentary worker disabled by configuration.");
    return;
  }
  if (!configuredProviders().length) {
    console.warn("Commentary worker has no configured AI provider; jobs remain queued.");
    return;
  }
  active = true;
  const workerGeneration = ++generation;
  const run = async () => {
    let waitMs = 5000;
    if (running) {
      if (active && generation === workerGeneration) timer = setTimeout(run, waitMs);
      return;
    }
    running = true;
    try { waitMs = (await processCommentaryBatch())?.waitMs ?? waitMs; }
    catch (error) { console.error("Commentary worker will retry.", error.code || error.name); }
    finally {
      running = false;
      if (active && generation === workerGeneration) timer = setTimeout(run, waitMs);
    }
  };
  // Wake at the next eligible request time rather than rounding to a fixed poll.
  void run();
}
export function stopCommentaryWorker() {
  active = false;
  generation++;
  clearTimeout(timer);
  timer = null;
}

export const getMatchCommentary = async matchId => {
  const rows = await prisma.commentary.findMany({
    where: { ball: { matchId } }, include: { ball: { select: { seq: true, overNumber: true, ballNumber: true } } },
    orderBy: { ball: { seq: "desc" } }, take: 100,
  });
  return rows.reverse();
};
