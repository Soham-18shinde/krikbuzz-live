
import prisma from "../config/db.js";
import { configuredProviders } from "./llm-provider.js";
import { validateCommentary } from "./commentary-format.js";
import { commentaryRetry } from "./commentary-retry.js";
import { getScorecard } from "./scorecard.service.js";
import { summaryFacts, renderSummary } from "./innings-summary.js";

const positive = (value, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

const interval = () =>
  Math.max(
    1000,
    60000 / positive(process.env.COMMENTARY_RPM, 2),
    positive(process.env.COMMENTARY_INTERVAL_MS, 30000)
  );

const daily = () =>
  Math.floor(positive(process.env.COMMENTARY_DAILY_LIMIT, 1000));

async function claim(providers) {
  return prisma.$transaction(async (tx) => {
    // Serialize claims across workers and provider quota reservations.
    const [{ now }] = await tx.$queryRaw`
      SELECT pg_advisory_xact_lock(hashtext('commentary-worker')::bigint)::text,
      clock_timestamp() AS now
    `;

    // Recover expired commentary leases.
    await tx.commentary.updateMany({
      where: {
        status: "PROCESSING",
        lockedAt: { lt: new Date(now.getTime() - 120000) },
      },
      data: {
        status: "PENDING",
        lockedAt: null,
        nextAttemptAt: now,
        errorCode: "LEASE_EXPIRED",
      },
    });

    // Recover expired summary leases.
    await tx.inningsSummary.updateMany({
      where: {
        status: "PROCESSING",
        lockedAt: { lt: new Date(now.getTime() - 120000) },
      },
      data: {
        status: "PENDING",
        lockedAt: null,
        nextAttemptAt: now,
        errorCode: "LEASE_EXPIRED",
      },
    });

    // Respect the global provider request interval.
    const global = await tx.providerUsage.findUnique({
      where: { id: "commentary:global" },
    });

    if (
      global?.lastRequestAt &&
      now - global.lastRequestAt < interval()
    ) {
      return {
        waitMs: Math.max(
          50,
          interval() - (now - global.lastRequestAt) + 50
        ),
      };
    }

    // PRIORITY 1: Live ball commentary.
    const jobs = await tx.commentary.findMany({
      where: {
        status: "PENDING",
        nextAttemptAt: { lte: now },
      },
      include: {
        ball: { include: { innings: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    });

    // PRIORITY 2: Innings summaries, only when no live commentary is waiting.
    const summary = jobs.length
      ? null
      : await tx.inningsSummary.findFirst({
          where: {
            status: "PENDING",
            nextAttemptAt: { lte: now },
          },
          include: { innings: true },
          orderBy: { createdAt: "asc" },
        });

    if (!summary && !jobs.length) {
      return { waitMs: 2000 };
    }

    // Reserve provider quota.
    for (const provider of providers) {
      const id = `commentary:${provider.name}`;

      const usage = await tx.providerUsage.findUnique({
        where: { id },
      });

      if (usage?.blockedUntil && usage.blockedUntil > now) {
        continue;
      }

      const dayId = `${id}:${now.toISOString().slice(0, 10)}`;

      const day = await tx.providerUsage.findUnique({
        where: { id: dayId },
      });

      if ((day?.requests ?? 0) >= daily()) {
        continue;
      }

      await tx.providerUsage.upsert({
        where: { id: dayId },
        create: { id: dayId, requests: 1 },
        update: { requests: { increment: 1 } },
      });

      await tx.providerUsage.upsert({
        where: { id: "commentary:global" },
        create: {
          id: "commentary:global",
          lastRequestAt: now,
        },
        update: {
          lastRequestAt: now,
        },
      });

      if (summary) {
        await tx.inningsSummary.update({
          where: { inningsId: summary.inningsId },
          data: {
            status: "PROCESSING",
            lockedAt: now,
            attempts: { increment: 1 },
          },
        });
      } else {
        await tx.commentary.updateMany({
          where: {
            id: { in: jobs.map((job) => job.id) },
            status: "PENDING",
          },
          data: {
            status: "PROCESSING",
            lockedAt: now,
            attempts: { increment: 1 },
          },
        });
      }

      return {
        provider,
        jobs,
        summary,
        lockedAt: now,
      };
    }

    return { waitMs: 30000 };
  }, {
    timeout: 15000,
    maxWait: 10000,
  });
}

async function processSummary({ provider, summary, lockedAt }) {
  try {
    const { matchId, cycle, number } = summary.innings;

    const facts = summaryFacts(
      await getScorecard(matchId, cycle, number)
    );

    const raw = await provider.generate(
      'Select and order the most useful verified innings highlights. Return JSON {"highlights":["score","batting","bowling"]} using only supplied fact keys. Score must be first. Include batting and bowling when available. Optionally include partnership and result. Do not write prose.',
      JSON.stringify(facts),
      undefined,
      { json: true }
    );

    const text = renderSummary(raw, facts);

    await prisma.inningsSummary.updateMany({
      where: {
        inningsId: summary.inningsId,
        status: "PROCESSING",
        lockedAt,
      },
      data: {
        text,
        status: "GENERATED",
        lockedAt: null,
        errorCode: null,
      },
    });
  } catch (error) {
    const unavailable = error.message === "SUMMARY_UNAVAILABLE";

    const policy = commentaryRetry(
      error,
      summary.attempts + 1,
      interval()
    );

    const permanent = [
      "HTTP_400",
      "HTTP_401",
      "HTTP_402",
      "HTTP_403",
      "HTTP_404",
    ].includes(policy.code);

    if (policy.blockProvider) {
      const id = `commentary:${provider.name}`;
      const blockedUntil = new Date(Date.now() + policy.delay);

      await prisma.providerUsage.upsert({
        where: { id },
        create: { id, blockedUntil },
        update: { blockedUntil },
      });
    }

    await prisma.inningsSummary.updateMany({
      where: {
        inningsId: summary.inningsId,
        status: "PROCESSING",
        lockedAt,
      },
      data: {
        status:
          unavailable || permanent || policy.failed
            ? "FAILED"
            : "PENDING",
        lockedAt: null,
        errorCode: unavailable
          ? "SUMMARY_UNAVAILABLE"
          : policy.code,
        nextAttemptAt: new Date(Date.now() + policy.delay),
      },
    });
  }
}

export async function processCommentaryBatch(
  providers = configuredProviders()
) {
  if (!providers.length) return;

  const batch = await claim(providers);

  if (!batch || batch.waitMs) return batch;

  const reservedAt = Date.now();

  // Process summary only when no eligible live commentary is waiting.
  if (batch.summary) {
    await processSummary(batch);

    return {
      waitMs: Math.max(
        50,
        interval() - (Date.now() - reservedAt)
      ),
    };
  }

  const { provider, jobs, lockedAt } = batch;

  let lines;

  try {
    const balls = jobs.map((job) => job.ball);

    // The database is the source of truth for every delivery.
    // Gemini receives facts as input but does not need to echo them.
    const prompt = JSON.stringify(
      balls.map((ball) => ({
        matchId: ball.matchId,
        seq: ball.seq,
        battingTeam: ball.innings.battingTeam,
        batter: ball.batter,
        bowler: ball.bowler,
        runs: ball.runs,
        extras: ball.extras,
        extraType: ball.extraType,
        dismissalType: ball.dismissalType,
        boundary: ball.boundary,
        isWicket: ball.isWicket,
      }))
    );

    const raw = await provider.generate(
      'Write one concise, natural cricket commentary line for each supplied delivery. Use only the supplied delivery facts. Return valid JSON in exactly this structure: {"lines":[{"matchId":"demo","seq":1,"text":"Commentary here"}]}. Copy matchId and seq exactly from each delivery. Include every supplied delivery exactly once. Do not return facts, additional fields, invented scores, invented player details, or information not present in the supplied data. Do not add Markdown fences or explanations.',
      prompt,
      undefined,
      { json: true }
    );

    // Verify every delivery identity and validate text against DB facts.
    lines = validateCommentary(raw, balls, {
      requireFacts: true,
    });
  } catch (error) {
    const now = Date.now();

    const policies = jobs.map((job) =>
      commentaryRetry(
        error,
        job.attempts + 1,
        interval()
      )
    );

    const policy = policies.reduce((a, b) =>
      a.delay > b.delay ? a : b
    );

    if (policy.blockProvider) {
      const id = `commentary:${provider.name}`;
      const blockedUntil = new Date(now + policy.delay);

      await prisma.providerUsage.upsert({
        where: { id },
        create: { id, blockedUntil },
        update: { blockedUntil },
      });
    }

    await prisma.$transaction(
      jobs.map((job, index) => {
        const currentPolicy = policies[index];

        return prisma.commentary.updateMany({
          where: {
            id: job.id,
            status: "PROCESSING",
            lockedAt,
          },
          data: {
            status: currentPolicy.failed
              ? "FAILED"
              : "PENDING",
            lockedAt: null,
            errorCode: currentPolicy.code,
            nextAttemptAt: new Date(
              now + currentPolicy.delay
            ),
          },
        });
      })
    );

    // Log the error category only. Never log API keys or raw provider output.
    console.warn(
      "Commentary batch deferred.",
      provider.name,
      `${error.code || error.message || "UNKNOWN_ERROR"}:${error.reason || "NO_REASON"}`,
      policy.code,
      jobs.length
    );

    return {
      waitMs: Math.max(
        50,
        interval() - (Date.now() - reservedAt)
      ),
    };
  }

  // Publish only if this worker still owns the lease.
  await prisma.$transaction(
    jobs.map((job) =>
      prisma.commentary.updateMany({
        where: {
          id: job.id,
          status: "PROCESSING",
          lockedAt,
        },
        data: {
          text: lines.get(
            `${job.ball.matchId}:${job.ball.seq}`
          ),
          status: "GENERATED",
          lockedAt: null,
          errorCode: null,
        },
      })
    )
  );

  return {
    waitMs: Math.max(
      50,
      interval() - (Date.now() - reservedAt)
    ),
  };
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
    console.warn(
      "Commentary worker has no configured AI provider; jobs remain queued."
    );
    return;
  }

  active = true;

  const workerGeneration = ++generation;

  const run = async () => {
    let waitMs = 5000;

    if (running) {
      if (active && generation === workerGeneration) {
        timer = setTimeout(run, waitMs);
      }
      return;
    }

    running = true;

    try {
      waitMs =
        (await processCommentaryBatch())?.waitMs ?? waitMs;
    } catch (error) {
      console.error(
        "Commentary worker will retry.",
        error.code || error.name
      );
    } finally {
      running = false;

      if (active && generation === workerGeneration) {
        timer = setTimeout(run, waitMs);
      }
    }
  };

  // Start immediately.
  void run();
}

export function stopCommentaryWorker() {
  active = false;
  generation++;

  clearTimeout(timer);
  timer = null;
}

export const getMatchCommentary = async (matchId) => {
  const rows = await prisma.commentary.findMany({
    where: {
      ball: { matchId },
    },
    include: {
      ball: {
        select: {
          seq: true,
          overNumber: true,
          ballNumber: true,
        },
      },
    },
    orderBy: {
      ball: { seq: "desc" },
    },
    take: 100,
  });

  return rows.reverse();
};
