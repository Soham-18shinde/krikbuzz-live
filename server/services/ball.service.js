import prisma from "../config/db.js";
import { settleCompletedOver } from "./prediction.service.js";
import { applyDelivery, createInningsState, replayInnings } from "./cricket-engine.js";

export async function addBallInTransaction(tx, matchId, inningsId, delivery) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${matchId})::bigint)::text`;
  const innings = await tx.innings.findFirst({ where: { id: inningsId, matchId } });
  if (!innings) throw new Error("INNINGS_NOT_FOUND");
  if (innings.completed) throw new Error("INNINGS_COMPLETE");
  const squad = await tx.matchPlayer.findMany({ where: { matchId }, include: { player: true } });
  let data;
  let completed = false;
  if (squad.filter(p => p.playingXI).length === 22) {
    const latest = await tx.innings.findFirst({ where: { matchId }, orderBy: [{ cycle: "desc" }, { number: "desc" }] });
    if (latest.id !== innings.id) throw new Error("INNINGS_COMPLETE");
    const balls = await tx.ball.findMany({ where: { inningsId }, orderBy: { seq: "asc" } });
    const first = innings.number === 2 ? await tx.innings.findFirst({
      where: { matchId, cycle: innings.cycle, number: 1 },
    }) : null;
    const target = first ? first.runs + 1 : null;
    const state = replayInnings(squad, innings, balls, target);
    try { data = applyDelivery(state, delivery); }
    catch { throw new Error("INVALID_DELIVERY"); }
    completed = state.completed;
  } else {
    const { batter, bowler, runs = 0, extras = 0, isWicket = false, isLegal = true } = delivery;
    if (!Number.isInteger(runs) || !Number.isInteger(extras) || runs < 0 || extras < 0 ||
        typeof isWicket !== "boolean" || typeof isLegal !== "boolean") throw new Error("INVALID_DELIVERY");
    data = { batter, bowler, runs, extras, isWicket, isLegal };
  }
  const last = await tx.ball.findFirst({ where: { matchId }, orderBy: { seq: "desc" }, select: { seq: true } });
  const ball = await tx.ball.create({ data: {
    ...data, matchId, inningsId, seq: (last?.seq ?? 0) + 1,
    overNumber: Math.floor(innings.legalBalls / 6), ballNumber: innings.legalBalls % 6 + 1,
  } });
  await tx.innings.update({ where: { id: inningsId }, data: {
    runs: { increment: data.runs + data.extras },
    wickets: { increment: Number(data.isWicket) },
    legalBalls: { increment: Number(data.isLegal) }, completed,
  } });
  await tx.commentary.create({ data: { ballId: ball.id, text: "", status: "PENDING" } });
  if (completed) await tx.inningsSummary.create({ data: { inningsId } });
  await settleCompletedOver(tx, inningsId, ball.overNumber, completed);
  return ball;
}

export const addBall = (matchId, inningsId, delivery) =>
  prisma.$transaction(tx => addBallInTransaction(tx, matchId, inningsId, delivery));

export const getBallsSince = (matchId, since) => prisma.ball.findMany({
  where: { matchId, seq: { gt: since } }, orderBy: { seq: "asc" },
});
