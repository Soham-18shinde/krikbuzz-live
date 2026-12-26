import "dotenv/config";
import prisma from "./config/db.js";
import { archiveAndResetDemo } from "./services/demo-data.js";

const args = process.argv.slice(2);
let neon = false;
try { neon = new URL(process.env.DATABASE_URL).hostname.endsWith(".neon.tech"); } catch {}

const countSelection = { balls: true, squad: true, predictions: true, chatMessages: true, innings: true };
const expectedTables = new Set(["Innings", "Ball", "Prediction", "ChatMessage", "MatchPlayer"]);

async function inspect(tx) {
  const match = await tx.match.findUnique({
    where: { id: "demo" },
    select: { teamA: true, teamB: true, status: true, _count: { select: countSelection } },
  });
  const keys = await tx.$queryRaw`
    SELECT c.conrelid::regclass::text AS table_name, c.confupdtype::text AS action,
      (SELECT array_agg(a.attname::text ORDER BY k.ord)
       FROM unnest(c.confkey) WITH ORDINALITY k(num, ord)
       JOIN pg_attribute a ON a.attrelid = c.confrelid AND a.attnum = k.num) AS columns
    FROM pg_constraint c
    WHERE c.contype = 'f' AND c.confrelid = '"Match"'::regclass
  `;
  const validKeys = keys.length === expectedTables.size && keys.every(k =>
    expectedTables.has(k.table_name.replaceAll('"', "")) && k.action === "c" &&
    k.columns.length === 1 && k.columns[0] === "id");
  return { match, validKeys, foreignKeyCount: keys.length };
}

try {
  if (!neon) throw new Error("NEON_HOST_REQUIRED");
  if (!args.includes("--confirm-neon-demo-repair")) {
    const result = await inspect(prisma);
    console.log("Read-only inspection", JSON.stringify(result));
    console.log("No records changed. Use --confirm-neon-demo-repair to archive the corrupted demo.");
  } else {
    const result = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('demo')::bigint)::text`;
      const { match, validKeys } = await inspect(tx);
      if (!validKeys) throw new Error("UNEXPECTED_FOREIGN_KEYS");
      if (!match || match.teamA !== "India" || match.teamB !== "Australia" ||
          match.status !== "LIVE" || match._count.innings !== 8 ||
          match._count.squad !== 0 || match._count.balls < 1) {
        throw new Error("DEMO_DOES_NOT_MATCH_EXPECTED_CORRUPTION");
      }
      const archivedId = await archiveAndResetDemo(tx);
      const archived = await tx.match.findUnique({ where: { id: archivedId },
        select: { _count: { select: countSelection } } });
      const clean = await tx.match.findUnique({ where: { id: "demo" },
        select: { status: true, squad: { where: { playingXI: true }, select: { team: true } },
          innings: { select: { number: true, cycle: true, battingTeam: true } },
          _count: { select: countSelection } } });
      if (!archived || Object.keys(match._count).some(k => archived._count[k] !== match._count[k]) ||
          clean.status !== "LIVE" || clean._count.balls !== 0 || clean._count.innings !== 1 ||
          clean.innings[0].number !== 1 || clean.innings[0].cycle !== 1 ||
          clean.innings[0].battingTeam !== "India" ||
          ["India", "Australia"].some(team => clean.squad.filter(p => p.team === team).length !== 11)) {
        throw new Error("POST_REPAIR_VERIFICATION_FAILED");
      }
      return { archived: true, clean: clean._count, playingXI: clean.squad.length };
    }, { timeout: 60000, maxWait: 15000 });
    console.log("Repair committed", JSON.stringify(result));
  }
} catch (error) {
  const known = ["NEON_HOST_REQUIRED", "UNEXPECTED_FOREIGN_KEYS", "DEMO_DOES_NOT_MATCH_EXPECTED_CORRUPTION", "POST_REPAIR_VERIFICATION_FAILED"];
  console.error("Repair not completed.", known.includes(error.message) ? error.message : error.code || error.name);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
