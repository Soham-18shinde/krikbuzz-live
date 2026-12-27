
import prisma from "../config/db.js";
import { BUCKETS, getBucket, getPoints, nextEligibleOver } from "./prediction-rules.js";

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

    const current = await tx.innings.findFirst({
      where: { matchId }, orderBy: [{ cycle: "desc" }, { number: "desc" }],
    });
    const cycle = current?.cycle ?? 1;
    const innings = await tx.innings.findFirst({
      where: {
        matchId,
        cycle,
        number: inningsNumber,
      },
    });

    if (!innings || innings.completed || !current || innings.id !== current.id || overNumber > innings.maxOvers) {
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

    // An illegal delivery also starts the current over.
    const currentOver = Math.floor(current.legalBalls / 6);
    const existingBall = await tx.ball.findFirst({
      where: {
        inningsId: innings.id,
        overNumber: currentOver,
      },
      select: { id: true },
    });

    const eligible = nextEligibleOver(current.legalBalls, Boolean(existingBall));
    if (overNumber < eligible) throw new Error("PREDICTION_LOCKED");
    if (overNumber !== eligible) throw new Error("INVALID_OVER");

    return tx.prediction.create({
      data: {
        userId,
        matchId,
        cycle,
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
  dbOverNumber,
  inningsCompleted = false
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
  if (legalBallCount !== 6 && !inningsCompleted) return;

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
      cycle: innings.cycle,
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

  // An over that never began cannot be scored after the innings ends.
  if (inningsCompleted) {
    await tx.prediction.updateMany({
      where: { matchId: innings.matchId, cycle: innings.cycle, inningsNumber: innings.number, settledAt: null },
      data: { points: 0, settledAt: new Date() },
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
