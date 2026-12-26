import "dotenv/config";
import prisma from "./config/db.js";
import { archiveAndResetDemo } from "./services/demo-data.js";

const url = process.env.DATABASE_URL;
let local = false;
try { local = ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname); } catch {}
if (!process.argv.includes("--confirm-demo-reset") || !local ||
    !["development", "test"].includes(process.env.NODE_ENV)) {
  console.error("Reset requires a local database, NODE_ENV=development or test, and --confirm-demo-reset.");
  process.exitCode = 1;
} else {
  try {
    const archived = await prisma.$transaction(archiveAndResetDemo, { timeout: 30000 });
    console.log("Clean demo created.", archived ? "Previous demo archived." : "No previous demo existed.");
  } catch (error) {
    console.error("Demo reset failed.", error.code || error.name);
    process.exitCode = 1;
  } finally { await prisma.$disconnect(); }
}
