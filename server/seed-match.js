import "dotenv/config";
import prisma from "./config/db.js";

async function seedMatch() {
  try {
    const match = await prisma.match.create({
      data: {
        teamA: "India",
        teamB: "Australia",
        venue: "Melbourne Cricket Ground",
        status: "LIVE",
        innings: {
          create: {
            number: 1,
            battingTeam: "India",
            bowlingTeam: "Australia",
          },
        },
      },
      include: {
        innings: true,
      },
    });

    console.log(JSON.stringify(match, null, 2));
  } catch (error) {
    console.error(error);
  } finally {
    await prisma.$disconnect();
  }
}

seedMatch();