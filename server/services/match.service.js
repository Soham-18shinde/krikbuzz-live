import prisma from "../config/db.js";

export const getAllMatches = async () => {
  return prisma.match.findMany({
    include: {
      innings: {
        orderBy: [{ cycle: "desc" }, { number: "desc" }],
        take: 2,
        select: {
          number: true,
          battingTeam: true,
          bowlingTeam: true,
          runs: true,
          wickets: true,
          legalBalls: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  }).then(matches => matches.map(match => ({ ...match, innings: match.innings.reverse() })));
};

export const getMatchById = async (matchId) => {
  const latest = matchId === "demo" ? await prisma.innings.findFirst({
    where: { matchId }, orderBy: [{ cycle: "desc" }, { number: "desc" }], select: { cycle: true },
  }) : null;
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      innings: {
        ...(latest ? { where: { cycle: latest.cycle, number: { in: [1, 2] } } } : {}),
        orderBy: [{ cycle: "asc" }, { number: "asc" }],
      },
      squad: { include: { player: true }, orderBy: [{ team: "asc" }, { battingOrder: "asc" }] },
    },
  });
  if (!match || matchId !== "demo") return match;
  const firstBall = await prisma.ball.findFirst({
    where: { matchId, inningsId: { in: match.innings.map(i => i.id) } },
    orderBy: { seq: "asc" }, select: { seq: true },
  });
  const lastBall = firstBall ? null : await prisma.ball.findFirst({
    where: { matchId }, orderBy: { seq: "desc" }, select: { seq: true },
  });
  const scorecardInnings = await prisma.innings.findMany({
    where: { matchId }, orderBy: [{ cycle: "desc" }, { number: "desc" }], take: 40,
    select: { id: true, cycle: true, number: true, battingTeam: true },
  });
  return { ...match, scorecardInnings, initialSince: firstBall ? firstBall.seq - 1 : lastBall?.seq ?? 0 };
};
