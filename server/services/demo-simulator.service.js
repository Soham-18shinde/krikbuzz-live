import prisma from "../config/db.js";
import { addBallInTransaction } from "./ball.service.js";
import { publishBall } from "./websocket.service.js";
import { ensureDemoData } from "./demo-data.js";
import { nextDemoInnings } from "./cricket-engine.js";

let timer = null;
let running = false;

function outcome() {
  const roll = Math.random();
  if (roll < 0.012) return { dismissalType: "BOWLED" };
  if (roll < 0.016) return { dismissalType: "RUN_OUT" };
  if (roll < 0.045) return { extraType: "WIDE", extras: 1 };
  if (roll < 0.065) return { extraType: "NO_BALL", extras: 1 };
  if (roll < 0.08) return { extraType: "BYE", extras: 1 };
  if (roll < 0.09) return { extraType: "LEG_BYE", extras: 1 };
  const scores = [0, 0, 0, 1, 1, 1, 2, 3, 4, 4, 6];
  const runs = scores[Math.floor(Math.random() * scores.length)];
  return { runs, boundary: runs === 4 || runs === 6 };
}

async function tick() {
  const ball = await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('demo')::bigint)::text`;
    await ensureDemoData(tx);
    const last = await tx.ball.findFirst({ where: { matchId: "demo" }, orderBy: { seq: "desc" } });
    const [{ now }] = await tx.$queryRaw`SELECT clock_timestamp() AS now`;
    if (last && now.getTime() - last.createdAt.getTime() < 2900) return null;
    let innings = await tx.innings.findFirst({
      where: { matchId: "demo" }, orderBy: [{ cycle: "desc" }, { number: "desc" }],
    });
    if (innings.completed) {
      const next = nextDemoInnings(innings);
      innings = await tx.innings.create({ data: { matchId: "demo", maxOvers: 20, ...next } });
    }
    return addBallInTransaction(tx, "demo", innings.id, outcome());
  }, { timeout: 30000 });
  if (ball) publishBall(ball);
}

export function startDemoSimulator() {
  if (timer) return;
  const run = async () => {
    if (running) return;
    running = true;
    try { await tick(); }
    catch (error) {
      console.error("Demo simulation will retry.", error.code || error.message === "DEMO_RESET_REQUIRED" && "DEMO_RESET_REQUIRED" || error.name);
    } finally { running = false; }
  };
  timer = setInterval(run, 3000);
  void run();
}

export function stopDemoSimulator() {
  clearInterval(timer);
  timer = null;
}
