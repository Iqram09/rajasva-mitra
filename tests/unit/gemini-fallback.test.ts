import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@google/genai";
import { GeminiEngine } from "@/lib/ai/gemini";
import { AIProviderError, type DraftRemarksInput } from "@/lib/ai/types";

const input: DraftRemarksInput = {
  locale: "en",
  purpose: "RETURN",
  officerNotes: "March salary slip missing",
  referenceNumber: "RM-INC-2026-000001",
  stage: "DOCUMENT_VERIFICATION",
  issues: [],
  income: null,
};
const OK = { text: JSON.stringify({ remarks: "Please submit the salary slip for March 2026." }) };
const apiError = (status: number) => new ApiError({ message: `HTTP ${status}`, status });

/** Engine whose Gemini client answers per model from a script (no network). */
function engineWith(script: Record<string, (() => unknown)[]>) {
  const engine = new GeminiEngine("test-key", "primary", 30_000, false, ["fallback-1", "fallback-2"]);
  const calls: string[] = [];
  const generateContent = vi.fn(async (req: { model: string }) => {
    calls.push(req.model);
    const next = script[req.model]?.shift();
    if (!next) throw apiError(503);
    return next();
  });
  (engine as unknown as { client: { models: { generateContent: typeof generateContent } } }).client.models.generateContent =
    generateContent;
  return { engine, calls };
}

describe("Gemini model fallback", () => {
  it("moves to the next model when the primary is overloaded, and reports the model used", async () => {
    const { engine, calls } = engineWith({
      primary: [() => Promise.reject(apiError(503))],
      "fallback-1": [() => OK],
    });
    const onModel = vi.fn();
    const result = await engine.draftRemarks(input, { onModel });
    expect(result.remarks).toContain("March 2026");
    expect(calls).toEqual(["primary", "fallback-1"]);
    expect(onModel).toHaveBeenCalledWith("fallback-1");
  });

  it("treats a used-up free-tier quota (429) like an overload: try the next model", async () => {
    const { engine, calls } = engineWith({
      primary: [() => Promise.reject(apiError(429))],
      "fallback-1": [() => Promise.reject(apiError(429))],
      "fallback-2": [() => OK],
    });
    await expect(engine.draftRemarks(input)).resolves.toBeDefined();
    expect(calls).toEqual(["primary", "fallback-1", "fallback-2"]);
  });

  it("reports RATE_LIMITED when every model is out of quota", async () => {
    const { engine, calls } = engineWith({
      primary: [() => Promise.reject(apiError(429))],
      "fallback-1": [() => Promise.reject(apiError(429))],
      "fallback-2": [() => Promise.reject(apiError(429))],
    });
    await expect(engine.draftRemarks(input)).rejects.toMatchObject({ code: "RATE_LIMITED" });
    expect(calls).toHaveLength(3);
  });

  it("does not try other models when the request itself is refused (configuration error)", async () => {
    const { engine, calls } = engineWith({ primary: [() => Promise.reject(apiError(400))] });
    const err = await engine.draftRemarks(input).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AIProviderError);
    expect((err as AIProviderError).code).toBe("CONFIG");
    expect(calls).toEqual(["primary"]);
  });

  it("hands over to the next model when one stalls past its per-model time limit", async () => {
    const stalled = () => Promise.reject(Object.assign(new Error("The operation timed out"), { name: "TimeoutError" }));
    const { engine, calls } = engineWith({ primary: [stalled], "fallback-1": [() => OK] });
    const onModel = vi.fn();
    await expect(engine.draftRemarks(input, { onModel })).resolves.toBeDefined();
    expect(calls).toEqual(["primary", "fallback-1"]);
    expect(onModel).toHaveBeenCalledWith("fallback-1");
  });

  it("retries a malformed answer once on the same model before falling back", async () => {
    const { engine, calls } = engineWith({
      primary: [() => ({ text: "not json" }), () => ({ text: JSON.stringify({ wrong: true }) })],
      "fallback-1": [() => OK],
    });
    await expect(engine.draftRemarks(input)).resolves.toBeDefined();
    expect(calls).toEqual(["primary", "primary", "fallback-1"]);
  });
});
