import "server-only";
import { env } from "@/lib/env";
import { DemoEngine } from "./demo";
import { GeminiEngine } from "./gemini";
import type { AIEngine } from "./types";

export type AIMode = "live" | "demo" | "disabled";

let engine: AIEngine | null | undefined;
let override: AIEngine | null | undefined;

export function aiMode(): AIMode {
  return env().AI_MODE;
}

/** The configured engine, or null when AI assistance is disabled. */
export function getEngine(): AIEngine | null {
  if (override !== undefined) return override;
  if (engine !== undefined) return engine;
  const e = env();
  if (e.AI_MODE === "disabled") engine = null;
  else if (e.AI_MODE === "live")
    engine = new GeminiEngine(e.GEMINI_API_KEY!, e.GEMINI_MODEL, e.AI_TIMEOUT_MS, e.DEMO_MODE, e.GEMINI_FALLBACK_MODELS);
  else engine = new DemoEngine();
  return engine;
}

/** Test hook: substitute a fake engine (e.g. one that simulates an outage). */
export function setEngineForTesting(e: AIEngine | null | undefined) {
  override = e;
}
