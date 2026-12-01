import "dotenv/config";
import { defineConfig } from "prisma/config";

// The CLI (migrations) prefers DIRECT_URL: on Supabase, DATABASE_URL points at the
// transaction pooler, which cannot run migrations. The app runtime uses DATABASE_URL.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env["DIRECT_URL"] || process.env["DATABASE_URL"],
  },
});
