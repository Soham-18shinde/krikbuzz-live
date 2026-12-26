
import prisma from "../config/db.js";

const BUCKETS = ["RUNS_0_5", "RUNS_6_10", "RUNS_11_PLUS"];

const getBucket = (runs) => {
  if (runs <= 5) return "RUNS_0_5";
  if (runs <= 10) return "RUNS_6_10";
  return "RUNS_11_PLUS";
};

const getPoints = (predicted, actual) => {
  if (predicted === actual) return 10;

  const predictedIndex = BUCKETS.indexOf(predicted);
  const actualIndex = BUCKETS.indexOf(actual);

  return Math.abs(predictedIndex - actualIndex) === 1 ? 3 : 0;
};

export const submitPrediction = async ({
  userId,
  matchId,
  inningsNumber,
  overNumber,
  bucket,
}) => {
  return prisma.$transaction(async (tx) => {
    // Use the same match lock as delivery creation.
    // This prevents a prediction racing with the first delivery.
    await tx.$queryRaw`
      SELECT pg_advisory_xact_lock(hashtext(${matchId})::bigint)::text
    `;

    if (!BUCKETS.includes(bucket)) {
      throw new Error("INVALID_BUCKET");
    }

    if (
      !Number.isInteger(inningsNumber) ||
      inningsNumber < 1 ||
      !Number.isInteger(overNumber) ||
      overNumber < 1
    ) {
      throw new Error("INVALID_OVER");
    }

    const innings = await tx.innings.findFirst({
      where: {
        matchId,
        number: inningsNumber,
      },
    });

    if (!innings) {
      throw new Error("INNINGS_NOT_FOUND");
    }

    const match = await tx.match.findUnique({
      where: { id: matchId },
      select: { status: true },
    });

    if (!match) {
      throw new Error("MATCH_NOT_FOUND");
    }

    if (match.status !== "LIVE") {
      throw new Error("MATCH_NOT_LIVE");
    }

    // Database overNumber is zero-based.
    // API overNumber is one-based.
    const dbOverNumber = overNumber - 1;

    // Any delivery, including an illegal delivery, locks the over.
    const existingBall = await tx.ball.findFirst({
      where: {
        inningsId: innings.id,
        overNumber: dbOverNumber,
      },
      select: { id: true },
    });

    if (existingBall) {
      throw new Error("PREDICTION_LOCKED");
    }

    return tx.prediction.create({
      data: {
        userId,
        matchId,
        inningsNumber,
        overNumber,
        bucket,
      },
    });
  });
};

// Called inside the delivery transaction after the innings score updates.
export const settleCompletedOver = async (
  tx,
  inningsId,
  dbOverNumber
) => {
  const innings = await tx.innings.findUnique({
    where: { id: inningsId },
  });

  if (!innings) return;

  const legalBallCount = await tx.ball.count({
    where: {
      inningsId,
      overNumber: dbOverNumber,
      isLegal: true,
    },
  });

  // An over is completed after six legal deliveries.
  if (legalBallCount !== 6) return;

  const deliveries = await tx.ball.findMany({
    where: {
      inningsId,
      overNumber: dbOverNumber,
    },
    select: {
      runs: true,
      extras: true,
    },
  });

  const totalRuns = deliveries.reduce(
    (total, ball) => total + ball.runs + ball.extras,
    0
  );

  const actualBucket = getBucket(totalRuns);
  const apiOverNumber = dbOverNumber + 1;

  const predictions = await tx.prediction.findMany({
    where: {
      matchId: innings.matchId,
      inningsNumber: innings.number,
      overNumber: apiOverNumber,
      settledAt: null,
    },
  });

  for (const prediction of predictions) {
    await tx.prediction.update({
      where: { id: prediction.id },
      data: {
        points: getPoints(prediction.bucket, actualBucket),
        settledAt: new Date(),
      },
    });
  }

  return {
    overNumber: apiOverNumber,
    totalRuns,
    actualBucket,
    predictionsSettled: predictions.length,
  };
};

export const getLeaderboard = async (matchId) => {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });

  if (!match) {
    throw new Error("MATCH_NOT_FOUND");
  }

  const results = await prisma.prediction.groupBy({
    by: ["userId"],
    where: { matchId },
    _sum: { points: true },
    _count: { id: true },
    orderBy: {
      _sum: { points: "desc" },
    },
  });

  const leaderboard = await Promise.all(
    results.map(async (result) => {
      const user = await prisma.user.findUnique({
        where: { id: result.userId },
        select: {
          id: true,
          name: true,
        },
      });

      return {
        userId: result.userId,
        name: user?.name ?? "Unknown",
        points: result._sum.points ?? 0,
        predictions: result._count.id,
      };
    })
  );

  return leaderboard;
};
