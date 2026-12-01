import "dotenv/config";
import { execSync } from "node:child_process";

/** Applies migrations to the dedicated test database before integration tests run. */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL is required for integration tests");
  if (!/_test(\?|$)/.test(new URL(url).pathname + (new URL(url).search || ""))) {
    throw new Error("TEST_DATABASE_URL must point at a database whose name ends in _test (tests truncate all tables).");
  }
  execSync("npx prisma migrate deploy", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
  });
}
