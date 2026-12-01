/**
 * Resets the LOCAL demo database: applies pending migrations, then re-seeds.
 * There is intentionally no HTTP endpoint for this. The seed script itself refuses
 * to run against a non-local database unless SEED_ALLOW_REMOTE=true.
 *
 *   npm run db:reset
 */
import "dotenv/config";
import { execSync } from "node:child_process";

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to reset demo data with NODE_ENV=production.");
  process.exit(1);
}

execSync("npx prisma migrate deploy", { stdio: "inherit" });
execSync("npx tsx prisma/seed.ts", { stdio: "inherit" });
