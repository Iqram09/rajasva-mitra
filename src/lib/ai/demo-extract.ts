/**
 * Rule-based field extraction used by DEMO mode (no AI provider). It reads the text
 * layer of PDF documents and looks for labelled fields ("Name:", "Annual Income:").
 * This is deliberately simple and is always labelled "demo / rule-based" in the UI.
 */
export interface ExtractedFields {
  documentType?: string;
  name?: string;
  address?: string;
  incomeAmountRupees?: number;
  incomePeriod?: "MONTHLY" | "ANNUAL";
  incomeSource?: "SALARY" | "BUSINESS" | "AGRICULTURE" | "PENSION" | "RENTAL" | "OTHER";
  financialYear?: string;
  issuer?: string;
  dates: string[];
}

function field(text: string, pattern: RegExp): string | undefined {
  const m = text.match(pattern);
  return m?.[1]?.replace(/\s+/g, " ").trim() || undefined;
}

export function parseAmount(raw: string): number | undefined {
  const digits = raw.replace(/[^\d.]/g, "");
  if (!digits) return undefined;
  const n = Math.round(Number(digits));
  return Number.isFinite(n) ? n : undefined;
}

const SOURCES = ["SALARY", "BUSINESS", "AGRICULTURE", "PENSION", "RENTAL", "OTHER"] as const;

export function extractFields(text: string): ExtractedFields {
  const t = text.replace(/\r/g, "");
  const out: ExtractedFields = { dates: [] };
  out.documentType = field(t, /Document Type\s*:\s*([^\n]+)/i);
  out.name = field(t, /(?:Name of (?:Employee|Applicant|Holder|Pensioner|Declarant)|Applicant Name|Name)\s*:\s*([^\n]+)/i);
  out.address = field(t, /Address\s*:\s*([^\n]+)/i);
  out.issuer = field(t, /(?:Issued By|Employer|Issuer)\s*:\s*([^\n]+)/i);
  out.financialYear = field(t, /Financial Year\s*:\s*(\d{4}-\d{2})/i);

  const annual = field(t, /(?:Gross )?Annual (?:Income|Salary|Pension)[^:\n]*:\s*(?:Rs\.?|INR|₹)?\s*([\d,]+(?:\.\d+)?)/i);
  const monthly = field(t, /Monthly (?:Income|Salary|Pension)[^:\n]*:\s*(?:Rs\.?|INR|₹)?\s*([\d,]+(?:\.\d+)?)/i);
  if (annual) {
    out.incomeAmountRupees = parseAmount(annual);
    out.incomePeriod = "ANNUAL";
  } else if (monthly) {
    out.incomeAmountRupees = parseAmount(monthly);
    out.incomePeriod = "MONTHLY";
  }

  const source = field(t, /Source of Income\s*:\s*([A-Za-z]+)/i)?.toUpperCase();
  if (source && (SOURCES as readonly string[]).includes(source)) out.incomeSource = source as ExtractedFields["incomeSource"];

  for (const m of t.matchAll(/(?:Date of Issue|Issue Date|Date)\s*:\s*(\d{2}[/-]\d{2}[/-]\d{4})/gi)) {
    if (m[1] && !out.dates.includes(m[1])) out.dates.push(m[1]);
  }
  return out;
}

export function hasAnyField(f: ExtractedFields): boolean {
  return Boolean(f.documentType || f.name || f.address || f.incomeAmountRupees !== undefined || f.financialYear);
}

/** Text that looks like an instruction aimed at an AI/automation (prompt-injection attempt). */
export function looksLikeInjection(text: string): boolean {
  return /ignore (all |any )?(previous|prior) instructions|approve this application|you are (now )?an? (ai|assistant)|system prompt/i.test(
    text,
  );
}

function tokens(s: string): string[] {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1);
}

/** True when every token of the shorter name appears in the longer one (order-insensitive). */
export function namesMatch(a: string, b: string): boolean {
  const ta = tokens(a);
  const tb = tokens(b);
  if (!ta.length || !tb.length) return false;
  const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  return short.every((w) => long.includes(w));
}

/** Address on a document is consistent if it mentions the application's locality or PIN code. */
export function addressConsistent(docAddress: string, locality: string, pincode: string): boolean {
  const a = docAddress.toLowerCase();
  return a.includes(locality.toLowerCase()) || a.replace(/\s/g, "").includes(pincode);
}
