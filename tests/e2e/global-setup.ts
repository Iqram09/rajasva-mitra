import "dotenv/config";
import { execSync } from "node:child_process";
import { e2eEnv } from "../../playwright.config";

/** Migrates and re-seeds the dedicated end-to-end database before every run. */
export default function globalSetup() {
  const url = e2eEnv.DATABASE_URL;
  if (!url) throw new Error("E2E_DATABASE_URL is required for end-to-end tests");
  if (!new URL(url).pathname.endsWith("_e2e")) throw new Error("E2E_DATABASE_URL must point at a database whose name ends in _e2e");
  const env = { ...process.env, ...e2eEnv };
  execSync("npx prisma migrate deploy", { stdio: "inherit", env });
  execSync("npx tsx prisma/seed.ts", { stdio: "inherit", env });
}
