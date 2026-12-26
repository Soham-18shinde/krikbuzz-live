
import { settleCompletedOver } from "./prediction.service.js";
import prisma from "../config/db.js";

export const addBall = async (matchId, inningsId, delivery) => {
  return prisma.$transaction(async (tx) => {
    // Lock this match while allocating its sequence number
    await tx.$queryRaw`
      SELECT pg_advisory_xact_lock(hashtext(${matchId})::bigint)::text
    `;

    const innings = await tx.innings.findFirst({
      where: { id: inningsId, matchId },
    });

    if (!innings) throw new Error("INNINGS_NOT_FOUND");

    const {
      batter,
      bowler,
      runs = 0,
      extras = 0,
      isWicket = false,
      isLegal = true,
    } = delivery;

    if (
      !Number.isInteger(runs) ||
      !Number.isInteger(extras) ||
      runs < 0 ||
      extras < 0 ||
      typeof isLegal !== "boolean" ||
      typeof isWicket !== "boolean"
    ) {
      throw new Error("INVALID_DELIVERY");
    }

    // Allocate the next match-wide sequence number
    const lastBall = await tx.ball.findFirst({
      where: { matchId },
      orderBy: { seq: "desc" },
      select: { seq: true },
    });

    const seq = (lastBall?.seq ?? 0) + 1;

    // Save the delivery
    const ball = await tx.ball.create({
      data: {
        matchId,
        inningsId,
        seq,
        overNumber: Math.floor(innings.legalBalls / 6),
        ballNumber: (innings.legalBalls % 6) + 1,
        batter,
        bowler,
        runs,
        extras,
        isWicket,
        isLegal,
      },
    });

    // Update innings score
    await tx.innings.update({
      where: { id: inningsId },
      data: {
        runs: { increment: runs + extras },
        wickets: { increment: isWicket ? 1 : 0 },
        legalBalls: { increment: isLegal ? 1 : 0 },
      },
    });

    // Automatically settle predictions after six legal deliveries
    await settleCompletedOver(tx, inningsId, ball.overNumber);

    return ball;
  });
};

export const getBallsSince = async (matchId, since) => {
  return prisma.ball.findMany({
    where: {
      matchId,
      seq: { gt: since },
    },
    orderBy: { seq: "asc" },
  });
};
