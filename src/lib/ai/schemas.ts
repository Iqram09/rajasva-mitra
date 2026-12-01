/**
 * Structured AI outputs. Every response (live or demo) is validated against these
 * schemas before it is stored or shown. Note what is deliberately ABSENT: there is
 * no field for an approve/reject recommendation, an eligibility verdict or a
 * "document is authentic" flag. The AI cannot express a decision.
 */
import { z } from "zod";

export const SEVERITIES = ["LOW", "MEDIUM", "HIGH"] as const;
export const Severity = z.enum(SEVERITIES);
export type Severity = z.infer<typeof Severity>;

export const FINDING_TYPES = [
  "NAME_MISMATCH",
  "ADDRESS_MISMATCH",
  "INCOME_MISMATCH",
  "PERIOD_MISMATCH",
  "MISSING_DOCUMENT",
  "MISSING_INFORMATION",
  "UNREADABLE",
  "INCONSISTENT_DATES",
  "OTHER",
] as const;

export const FindingSchema = z.object({
  type: z.enum(FINDING_TYPES),
  severity: Severity,
  explanation: z.string().min(1).max(700),
  /** Opaque document reference such as "D2" (mapped to real IDs on the server). */
  documentRef: z.string().max(10).optional(),
  page: z.number().int().min(1).max(500).optional(),
  /** Short verbatim excerpt or value seen in the document. */
  evidence: z.string().max(300).optional(),
  suggestedVerification: z.string().min(1).max(500),
});
export type Finding = z.infer<typeof FindingSchema>;

export const ExtractedDocumentSchema = z.object({
  documentRef: z.string().max(10),
  detectedType: z.string().max(100),
  readability: z.enum(["READABLE", "PARTIALLY_READABLE", "UNREADABLE"]),
  applicantName: z.string().max(150).optional(),
  address: z.string().max(300).optional(),
  incomeAmountRupees: z.number().min(0).max(10_000_000).optional(),
  incomePeriod: z.enum(["MONTHLY", "ANNUAL"]).optional(),
  incomeSource: z.enum(["SALARY", "BUSINESS", "AGRICULTURE", "PENSION", "RENTAL", "OTHER"]).optional(),
  financialYear: z.string().max(12).optional(),
  issuer: z.string().max(150).optional(),
  relevantDates: z.array(z.string().max(40)).max(6).optional(),
  missingInformation: z.array(z.string().max(250)).max(6).optional(),
  unreadableSections: z.array(z.string().max(250)).max(6).optional(),
});
export type ExtractedDocument = z.infer<typeof ExtractedDocumentSchema>;

export const DocumentAnalysisSchema = z.object({
  overview: z.string().min(1).max(900),
  documents: z.array(ExtractedDocumentSchema).max(15),
  findings: z.array(FindingSchema).max(25),
});
export type DocumentAnalysis = z.infer<typeof DocumentAnalysisSchema>;

export const IncomeReviewSchema = z.object({
  explanation: z.string().min(1).max(1500),
  observations: z
    .array(
      z.object({
        type: z.enum(["DIFFERENCE", "DUPLICATE", "PERIOD", "SOURCE_MISSING", "AMBIGUITY", "OTHER"]),
        severity: Severity,
        explanation: z.string().min(1).max(600),
        evidence: z.string().max(300).optional(),
      }),
    )
    .max(12),
  clarificationQuestions: z.array(z.string().min(1).max(300)).max(6),
  suggestedVerification: z.array(z.string().min(1).max(300)).max(6),
});
export type IncomeReview = z.infer<typeof IncomeReviewSchema>;

export const CaseSummarySchema = z.object({
  summary: z.string().min(1).max(1800),
  completedChecks: z.array(z.string().min(1).max(250)).max(16),
  outstandingIssues: z.array(z.object({ issue: z.string().min(1).max(400), severity: Severity })).max(12),
  keyEvidence: z.array(z.object({ documentRef: z.string().max(10).optional(), description: z.string().min(1).max(300) })).max(12),
  clarificationQuestions: z.array(z.string().min(1).max(300)).max(6),
});
export type CaseSummary = z.infer<typeof CaseSummarySchema>;

export const DraftRemarksSchema = z.object({
  remarks: z.string().min(10).max(1500),
});
export type DraftRemarks = z.infer<typeof DraftRemarksSchema>;

/**
 * Keywords removed from the schema sent to the model. Gemini compiles the response
 * schema into a decoding constraint; length, count and range bounds multiply its
 * states until large schemas (document analysis) are refused with
 * "too many states for serving". The bounds are still enforced server-side: see
 * `clampToLimits` and the Zod validation that follows it.
 */
const SERVING_EXCLUDED = new Set([
  "$schema",
  "additionalProperties",
  "minLength",
  "maxLength",
  "minItems",
  "maxItems",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "pattern",
  "format",
]);

type JsonSchemaNode = {
  type?: string;
  properties?: Record<string, JsonSchemaNode>;
  items?: JsonSchemaNode;
  maxItems?: number;
  maxLength?: number;
};

const fullSchemas = new WeakMap<z.ZodType, JsonSchemaNode>();
function fullSchema(schema: z.ZodType): JsonSchemaNode {
  let json = fullSchemas.get(schema);
  if (!json) {
    json = z.toJSONSchema(schema, { io: "output" }) as JsonSchemaNode;
    fullSchemas.set(schema, json);
  }
  return json;
}

/** JSON Schema for the model's structured-output mode: structure, types and enums only. */
export function toResponseSchema(schema: z.ZodType): unknown {
  const strip = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(strip);
    if (node && typeof node === "object") {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(node)) {
        if (SERVING_EXCLUDED.has(k)) continue;
        // Inside `properties`, keys are field names, not keywords: keep them all.
        out[k] = k === "properties" ? Object.fromEntries(Object.entries(v as object).map(([p, s]) => [p, strip(s)])) : strip(v);
      }
      return out;
    }
    return node;
  };
  return strip(fullSchema(schema));
}

/**
 * Brings a model response within the schema's size limits before validation:
 * arrays are cut to `maxItems`, strings shortened to `maxLength` (ending in "…"),
 * and `null` object fields are dropped (treated as absent). Types, enums and
 * required fields are not touched — Zod still rejects anything malformed.
 */
export function clampToLimits(value: unknown, schema: z.ZodType): unknown {
  const walk = (v: unknown, node: JsonSchemaNode | undefined): unknown => {
    if (!node) return v;
    if (Array.isArray(v)) {
      const kept = typeof node.maxItems === "number" ? v.slice(0, node.maxItems) : v;
      return kept.map((item) => walk(item, node.items));
    }
    if (typeof v === "string") {
      return typeof node.maxLength === "number" && v.length > node.maxLength ? `${v.slice(0, node.maxLength - 1)}…` : v;
    }
    if (v && typeof v === "object" && node.properties) {
      const out: Record<string, unknown> = {};
      for (const [k, child] of Object.entries(v)) {
        if (child === null) continue;
        out[k] = walk(child, node.properties[k]);
      }
      return out;
    }
    return v;
  };
  return walk(value, fullSchema(schema));
}
