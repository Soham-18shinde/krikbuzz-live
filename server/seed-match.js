import "dotenv/config";
import prisma from "./config/db.js";
import { ensureDemoData } from "./services/demo-data.js";

try {
  await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('demo')::bigint)::text`;
    await ensureDemoData(tx);
  }, { timeout: 30000 });
  console.log("Demo match is ready.");
} catch (error) {
  console.error("Demo seed failed.", error.code || error.message === "DEMO_RESET_REQUIRED" && "DEMO_RESET_REQUIRED" || error.name);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
