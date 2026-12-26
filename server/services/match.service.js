import prisma from "../config/db.js";

export const getAllMatches = async () => {
  return prisma.match.findMany({
    include: {
      innings: {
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
  });
};

export const getMatchById = async (matchId) => {
  return prisma.match.findUnique({
    where: { id: matchId },
    include: {
      innings: true,
    },
  });
};