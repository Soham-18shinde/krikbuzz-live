
import prisma from "../config/db.js";
import { generateGeminiText } from "./gemini.service.js";

// Fallback commentary if Gemini is temporarily unavailable.
const createFallbackCommentary = (ball, innings) => {
  const totalRuns = ball.runs + ball.extras;

  let event;

  if (ball.isWicket) {
    event = `${ball.batter || "The batter"} is dismissed!`;
  } else if (totalRuns === 0) {
    event = "A dot ball. No runs scored.";
  } else if (totalRuns === 4) {
    event = "FOUR! The delivery reaches the boundary.";
  } else if (totalRuns === 6) {
    event = "SIX! The ball goes all the way.";
  } else {
    event = `${totalRuns} run(s) scored.`;
  }

  const overs = Math.floor(innings.legalBalls / 6);
  const balls = innings.legalBalls % 6;

  return `${ball.bowler || "The bowler"} to ${
    ball.batter || "the batter"
  }: ${event} ${innings.battingTeam} are ${innings.runs}/${innings.wickets} after ${overs}.${balls} overs.`;
};

export const generateBallCommentary = async (ballId) => {
  try {
    const ball = await prisma.ball.findUnique({
      where: { id: ballId },
      include: {
        innings: true,
      },
    });

    if (!ball) return;

    await prisma.commentary.upsert({
      where: { ballId },
      create: {
        ballId,
        text: "AI commentary generation in progress...",
        status: "PENDING",
      },
      update: {
        text: "AI commentary generation in progress...",
        status: "PENDING",
      },
    });

    const innings = ball.innings;

    const overs = Math.floor(innings.legalBalls / 6);
    const balls = innings.legalBalls % 6;

    const totalRuns = ball.runs + ball.extras;

    const userPrompt = `
Generate cricket commentary for this recorded delivery.

MATCH DATA:
Batting team: ${innings.battingTeam}
Bowling team: ${innings.bowlingTeam}
Batter: ${ball.batter || "Unknown"}
Bowler: ${ball.bowler || "Unknown"}
Batter runs recorded: ${ball.runs}
Extras recorded: ${ball.extras}
Total delivery runs: ${totalRuns}
Wicket: ${ball.isWicket ? "Yes" : "No"}
Legal delivery: ${ball.isLegal ? "Yes" : "No"}
Current innings score: ${innings.runs}/${innings.wickets}
Completed overs: ${overs}.${balls}
Delivery sequence: ${ball.seq}

Write concise, engaging professional cricket commentary in 1-2 sentences.

Use only the supplied match data.
Do not invent player actions, shots, fielding events or match statistics.
Do not change the recorded score or delivery outcome.
Do not call a delivery a boundary unless the supplied data supports it.
Return only the commentary text.
`;

    const commentaryText = await generateGeminiText({
      systemInstruction:
        "You are an expert cricket commentator. Generate accurate, natural and engaging ball-by-ball commentary. Never invent match events or statistics.",
      userPrompt,
      maxOutputTokens: 120,
    });

    await prisma.commentary.update({
      where: { ballId },
      data: {
        text: commentaryText,
        status: "GENERATED",
      },
    });

    console.log(`Gemini commentary generated for ball ${ball.seq}`);
  } catch (error) {
    console.error("AI commentary generation failed:", error);

    try {
      const ball = await prisma.ball.findUnique({
        where: { id: ballId },
        include: { innings: true },
      });

      if (ball) {
        await prisma.commentary.upsert({
          where: { ballId },
          create: {
            ballId,
            text: createFallbackCommentary(ball, ball.innings),
            status: "FAILED",
          },
          update: {
            text: createFallbackCommentary(ball, ball.innings),
            status: "FAILED",
          },
        });
      }
    } catch (fallbackError) {
      console.error("Fallback commentary failed:", fallbackError);
    }
  }
};

export const getMatchCommentary = async (matchId) => {
  return prisma.commentary.findMany({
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
      ball: { seq: "asc" },
    },
  });
};
