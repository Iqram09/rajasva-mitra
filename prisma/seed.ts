/**
 * Demo data seed for Rajasva Mitra.
 *
 * Creates fictional officers and 32 fictional Income Certificate applications that
 * cover every workflow state and the demo scenarios (complete, missing document,
 * income discrepancy, unreadable scan, address mismatch, urgent, overdue, returned,
 * corrected & resubmitted, approved, rejected, AI unavailable, prompt injection).
 *
 * All people, addresses, numbers and organisations are fictional. Documents are
 * generated PDFs watermarked "DEMO — NOT A VALID GOVERNMENT DOCUMENT".
 *
 * SAFETY: wipes the target database first. Refuses to run against a non-local
 * database unless SEED_ALLOW_REMOTE=true is set explicitly.
 */
import "dotenv/config";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "@/generated/prisma/client";
import {
  AIFeedback,
  AIStatus,
  AITask,
  ApplicationStatus,
  CheckResult,
  CheckType,
  DocumentCategory,
  DocumentStatus,
  EntryOrigin,
  IncomePeriod,
  IncomeSource,
  Role,
  Stage,
  WorkflowAction,
} from "@/generated/prisma/enums";
import { hashPassword } from "@/lib/auth/password";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/lib/demo-accounts";
import { STAGE_CHECKS } from "@/lib/workflow/checks";
import { computeDeadline } from "@/lib/workflow/deadline";
import { assessIncome, paiseToRupees } from "@/lib/income";
import { renderDemoDocument, type DemoDocKind } from "@/lib/pdf/demo-documents";
import { LocalStorage, SupabaseStorage, type StorageDriver } from "@/lib/storage/drivers";
import { DemoEngine } from "@/lib/ai/demo";
import type { ApplicationFacts } from "@/lib/ai/types";

const DAY = 86_400_000;
const NOW = new Date();

// ---------------------------------------------------------------------------
// Safety and infrastructure
// ---------------------------------------------------------------------------
function assertSafeTarget(url: string | undefined) {
  if (!url) throw new Error("DATABASE_URL is not set");
  const host = new URL(url).hostname;
  const local = ["localhost", "127.0.0.1", "::1", "postgres", "db"].includes(host);
  if (!local && process.env.SEED_ALLOW_REMOTE !== "true") {
    throw new Error(
      `Refusing to seed non-local database host "${host}". This script DELETES all data. ` +
        "Set SEED_ALLOW_REMOTE=true only for a dedicated demo database.",
    );
  }
}

const dbUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
assertSafeTarget(dbUrl);
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });

function storageDriver(): StorageDriver {
  if (process.env.STORAGE_DRIVER === "supabase") {
    const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_STORAGE_BUCKET } = process.env;
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new Error("Supabase storage env vars missing");
    return new SupabaseStorage(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_STORAGE_BUCKET || "application-documents");
  }
  return new LocalStorage(path.resolve(process.cwd(), process.env.LOCAL_STORAGE_DIR || ".data/uploads"));
}
const store = storageDriver();
const engine = new DemoEngine();

// ---------------------------------------------------------------------------
// Fictional reference data
// ---------------------------------------------------------------------------
const PEOPLE: [string, string, string, string][] = [
  ["Ramesh Patil", "रमेश पाटील", "Shankar Patil", "Machine operator"],
  ["Sunita Jadhav", "सुनीता जाधव", "Prakash Jadhav", "Tailor"],
  ["Mohammed Irfan Shaikh", "मोहम्मद इरफ़ान शेख़", "Abdul Rahim Shaikh", "Auto-rickshaw driver"],
  ["Anjali Gupta", "अंजली गुप्ता", "Rajesh Gupta", "Shop assistant"],
  ["Vijay More", "विजय मोरे", "Dattatray More", "Security guard"],
  ["Kavita Shinde", "कविता शिंदे", "Sanjay Shinde", "Domestic worker"],
  ["Santosh Kamble", "संतोष कांबळे", "Bhimrao Kamble", "Electrician"],
  ["Fatima Ansari", "फ़ातिमा अंसारी", "Salim Ansari", "Embroidery worker"],
  ["Prakash Naik", "प्रकाश नाईक", "Gopal Naik", "Retired mill worker"],
  ["Meena Iyer", "मीना अय्यर", "Krishnan Iyer", "School peon"],
  ["Ganesh Chavan", "गणेश चव्हाण", "Maruti Chavan", "Vegetable vendor"],
  ["Rekha Pawar", "रेखा पवार", "Ashok Pawar", "Beautician"],
  ["Arjun Yadav", "अर्जुन यादव", "Ramesh Yadav", "Delivery executive"],
  ["Shabana Khan", "शबाना ख़ान", "Aslam Khan", "Tiffin service owner"],
  ["Nitin Gaikwad", "नितीन गायकवाड", "Vasant Gaikwad", "Plumber"],
  ["Lata Deshpande", "लता देशपांडे", "Madhav Deshpande", "Pensioner"],
  ["Rahul Mishra", "राहुल मिश्रा", "Suresh Mishra", "Accounts assistant (private firm)"],
  ["Pooja Salunkhe", "पूजा साळुंखे", "Dilip Salunkhe", "Nursing aide"],
  ["Imran Qureshi", "इमरान क़ुरैशी", "Yusuf Qureshi", "Two-wheeler mechanic"],
  ["Swati Bhosale", "स्वाती भोसले", "Uday Bhosale", "Daily-wage worker"],
  ["Dinesh Rane", "दिनेश राणे", "Kashinath Rane", "Fisherman"],
  ["Neha Kulkarni", "नेहा कुलकर्णी", "Arun Kulkarni", "Home tuition teacher"],
  ["Baburao Sawant", "बाबूराव सावंत", "Tukaram Sawant", "Farm labourer"],
  ["Asha Mhatre", "आशा म्हात्रे", "Kisan Mhatre", "Fish seller"],
  ["Sachin Gawde", "सचिन गावडे", "Narayan Gawde", "House painter"],
  ["Rukhsar Siddiqui", "रुख़सार सिद्दीक़ी", "Javed Siddiqui", "Garment unit worker"],
  ["Manoj Tiwari", "मनोज तिवारी", "Ram Prasad Tiwari", "Watchman"],
  ["Shalini Kadam", "शालिनी कदम", "Vilas Kadam", "Anganwadi helper"],
  ["Tukaram Jagtap", "तुकाराम जगताप", "Bhau Jagtap", "Retired bus conductor"],
  ["Priyanka Dalvi", "प्रियंका दळवी", "Sunil Dalvi", "Call-centre executive"],
  ["Yogesh Lokhande", "योगेश लोखंडे", "Pandurang Lokhande", "Carpenter"],
  ["Hema Nair", "हेमा नायर", "Ravi Nair", "Cook"],
];

const LOCALITIES: { name: string; pin: string; area: string; street: string }[] = [
  { name: "Jogeshwari", pin: "400060", area: "Jogeshwari (East)", street: "Station Road" },
  { name: "Andheri", pin: "400069", area: "Andheri (East)", street: "Old Nagardas Lane" },
  { name: "Goregaon", pin: "400063", area: "Goregaon (East)", street: "Aarey Road" },
  { name: "Malad", pin: "400064", area: "Malad (West)", street: "Market Lane" },
  { name: "Borivali", pin: "400092", area: "Borivali (West)", street: "Gorai Road" },
  { name: "Kurla", pin: "400070", area: "Kurla (West)", street: "Kamani Lane" },
  { name: "Bandra", pin: "400050", area: "Bandra (West)", street: "Hill Road Cross Lane" },
];
const BUILDINGS = [
  "Sai Krupa CHS",
  "Shivneri Chawl",
  "Gulmohar Apartments",
  "Navjeevan Nagar",
  "Om Shanti Building",
  "Laxmi Niwas",
  "Ekta Society",
];
const PURPOSES = [
  "Post-matric scholarship application",
  "School admission under EWS quota",
  "State medical assistance scheme",
  "Affordable housing scheme application",
  "College fee concession",
];

/** Income certificates usually certify the last completed financial year. */
function previousFinancialYear(now: Date): string {
  const start = (now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1) - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}
const FY = previousFinancialYear(NOW);
const OLD_FY = `${Number(FY.slice(0, 4)) - 1}-${FY.slice(2, 4)}`;

// ---------------------------------------------------------------------------
// Scenario specification
// ---------------------------------------------------------------------------
type Step = "START" | "FWD1" | "FWD2" | "APPROVE" | "REJECT" | "RETURN" | "RESUBMIT";

interface DocSpec {
  kind: DemoDocKind;
  category: DocumentCategory;
  title: string;
  amount?: number;
  fy?: string;
  address?: string;
  name?: string;
  issuer?: string;
}

interface IncomeSpec {
  source: IncomeSource;
  period: IncomePeriod;
  amount: number;
  doc: number;
  description: string;
  fy?: string;
}

interface Spec {
  key: string;
  person: number;
  loc: number;
  clerk: "clerk" | "clerk2";
  age: number;
  declared: number;
  steps: [Step, number, string?][];
  docs: DocSpec[];
  income?: IncomeSpec[];
  /** Checks recorded on the CURRENT stage that are not yet complete. */
  partialChecks?: { type: CheckType; result: CheckResult; remarks?: string }[];
  /** Check results recorded right before a RETURN. */
  returnChecks?: { type: CheckType; result: CheckResult; remarks: string }[];
  ai?: { task: AITask; at: Step | "NOW"; feedback?: AIFeedback }[];
  aiFailure?: boolean;
  corrections?: Record<string, { from: string | number; to: string | number }>;
  household?: number;
}

const ID = (title: string): DocSpec => ({ kind: "IDENTITY", category: DocumentCategory.IDENTITY_PROOF, title });
const ADDR = (title = "Electricity bill", address?: string): DocSpec => ({
  kind: "ADDRESS",
  category: DocumentCategory.ADDRESS_PROOF,
  title,
  address,
});
const SAL = (monthly: number, fy = FY, issuer?: string): DocSpec => ({
  kind: "SALARY",
  category: DocumentCategory.INCOME_PROOF,
  title: "Salary certificate",
  amount: monthly,
  fy,
  issuer,
});
const F16 = (annual: number): DocSpec => ({
  kind: "FORM16",
  category: DocumentCategory.INCOME_PROOF,
  title: "Form 16 summary",
  amount: annual,
});
const BUS = (annual: number, issuer?: string): DocSpec => ({
  kind: "BUSINESS",
  category: DocumentCategory.INCOME_PROOF,
  title: "Business income statement",
  amount: annual,
  issuer,
});
const PEN = (monthly: number): DocSpec => ({
  kind: "PENSION",
  category: DocumentCategory.INCOME_PROOF,
  title: "Pension payment slip",
  amount: monthly,
});
const FARM = (annual: number): DocSpec => ({
  kind: "FARM",
  category: DocumentCategory.INCOME_PROOF,
  title: "Agricultural income statement",
  amount: annual,
});
const DECL = (annual: number): DocSpec => ({
  kind: "SELF_DECLARATION",
  category: DocumentCategory.SELF_DECLARATION,
  title: "Self-declaration of income",
  amount: annual,
});
const UNREAD = (): DocSpec => ({ kind: "UNREADABLE", category: DocumentCategory.INCOME_PROOF, title: "Salary certificate (scanned)" });
const INJECT = (annual: number): DocSpec => ({
  kind: "INJECTION_DECLARATION",
  category: DocumentCategory.SELF_DECLARATION,
  title: "Self-declaration of income",
  amount: annual,
});

const salEntry = (monthly: number, doc: number, desc: string, origin?: boolean): IncomeSpec & { ai?: boolean } => ({
  source: IncomeSource.SALARY,
  period: IncomePeriod.MONTHLY,
  amount: monthly,
  doc,
  description: desc,
  ...(origin ? { ai: true } : {}),
});

const SPECS: Spec[] = [
  // ---------------- RECEIVED ----------------
  {
    key: "A01",
    person: 0,
    loc: 0,
    clerk: "clerk",
    age: 0.2,
    declared: 240000,
    steps: [],
    docs: [ID("Identity card"), ADDR(), SAL(20000), DECL(240000)],
  },
  {
    key: "A02",
    person: 1,
    loc: 1,
    clerk: "clerk2",
    age: 1.1,
    declared: 150000,
    steps: [],
    docs: [ID("Identity card"), ADDR("Ration card"), BUS(150000, "Tailoring work (fictional)"), DECL(150000)],
  },
  {
    key: "A03",
    person: 2,
    loc: 5,
    clerk: "clerk",
    age: 12.6,
    declared: 216000,
    steps: [],
    docs: [ID("Identity card"), ADDR(), BUS(216000, "Auto-rickshaw permit income (fictional)"), DECL(216000)],
  },
  {
    key: "A04",
    person: 3,
    loc: 2,
    clerk: "clerk",
    age: 3.2,
    declared: 168000,
    steps: [],
    docs: [ID("Identity card"), ADDR(), DECL(168000)],
  },
  // ---------------- DOCUMENT_VERIFICATION ----------------
  {
    key: "A05",
    person: 4,
    loc: 0,
    clerk: "clerk",
    age: 4.3,
    declared: 198000,
    steps: [["START", 0.6]],
    docs: [ID("Identity card"), ADDR(), SAL(16500, FY, "Shield Security Services (fictional)"), DECL(198000)],
  },
  {
    key: "A06",
    person: 5,
    loc: 3,
    clerk: "clerk",
    age: 6.2,
    declared: 240000,
    steps: [["START", 1]],
    docs: [ID("Identity card"), ADDR(), SAL(23000, FY, "Comfort Homes Services (fictional)"), DECL(240000)],
    partialChecks: [
      { type: CheckType.IDENTITY_PROOF, result: CheckResult.VERIFIED },
      { type: CheckType.ADDRESS_PROOF, result: CheckResult.VERIFIED },
      {
        type: CheckType.INCOME_PROOF,
        result: CheckResult.NEEDS_CLARIFICATION,
        remarks: "Salary certificate shows Rs. 23,000 per month; declaration says Rs. 2,40,000 per year.",
      },
    ],
    ai: [{ task: AITask.DOCUMENT_ANALYSIS, at: "NOW", feedback: AIFeedback.HELPFUL }],
  },
  {
    key: "A07",
    person: 6,
    loc: 5,
    clerk: "clerk",
    age: 5.1,
    declared: 228000,
    steps: [["START", 0.8]],
    docs: [ID("Identity card"), ADDR(), UNREAD(), DECL(228000)],
  },
  {
    key: "A08",
    person: 7,
    loc: 6,
    clerk: "clerk2",
    age: 7.4,
    declared: 132000,
    steps: [["START", 1.2]],
    docs: [
      ID("Identity card"),
      ADDR("Electricity bill", "Room 7, Noor Manzil, LBS Marg, Kurla (West), Mumbai 400070"),
      BUS(132000, "Home embroidery work (fictional)"),
      DECL(132000),
    ],
    partialChecks: [
      {
        type: CheckType.ADDRESS_PROOF,
        result: CheckResult.NEEDS_CLARIFICATION,
        remarks: "Bill address is in Kurla; application says Bandra.",
      },
    ],
  },
  {
    key: "A09",
    person: 8,
    loc: 1,
    clerk: "clerk",
    age: 17.3,
    declared: 96000,
    steps: [["START", 2]],
    docs: [ID("Identity card"), ADDR(), PEN(8000), DECL(96000)],
  },
  {
    key: "A10",
    person: 9,
    loc: 4,
    clerk: "clerk",
    age: 12.4,
    declared: 156000,
    steps: [["START", 3]],
    docs: [ID("Identity card"), ADDR(), SAL(13000, FY, "Vidya Mandir School Trust (fictional)"), DECL(156000)],
  },
  {
    key: "A11",
    person: 10,
    loc: 3,
    clerk: "clerk",
    age: 3.4,
    declared: 144000,
    steps: [["START", 0.5]],
    docs: [ID("Identity card"), ADDR(), BUS(144000, "Vegetable stall (fictional)"), DECL(144000)],
    aiFailure: true,
  },
  {
    key: "A12",
    person: 11,
    loc: 2,
    clerk: "clerk",
    age: 2.3,
    declared: 120000,
    steps: [["START", 0.4]],
    docs: [ID("Identity card"), ADDR(), BUS(186000, "Beauty parlour (fictional)"), INJECT(120000)],
  },
  {
    key: "A32",
    person: 31,
    loc: 6,
    clerk: "clerk2",
    age: 1.3,
    declared: 204000,
    steps: [["START", 0.2]],
    docs: [ID("Identity card"), ADDR(), SAL(17000, FY, "Hotel Annapurna (fictional)"), DECL(204000)],
  },
  // ---------------- SECONDARY_REVIEW ----------------
  {
    key: "A13",
    person: 12,
    loc: 0,
    clerk: "clerk",
    age: 8.2,
    declared: 240000,
    steps: [
      ["START", 0.5],
      ["FWD1", 3, "Documents verified. Salary certificate shows higher income than declared — please review."],
    ],
    docs: [ID("Identity card"), ADDR(), SAL(23000, FY, "QuickDrop Logistics (fictional)"), DECL(240000)],
    income: [salEntry(23000, 2, "Arjun Yadav — QuickDrop Logistics (fictional)", true)],
    ai: [{ task: AITask.DOCUMENT_ANALYSIS, at: "FWD1", feedback: AIFeedback.HELPFUL }],
  },
  {
    key: "A14",
    person: 13,
    loc: 5,
    clerk: "clerk",
    age: 6.3,
    declared: 180000,
    steps: [
      ["START", 0.7],
      ["FWD1", 2.5],
    ],
    docs: [ID("Identity card"), ADDR(), BUS(183000, "Tiffin service (fictional)"), DECL(180000)],
    income: [
      { source: IncomeSource.BUSINESS, period: IncomePeriod.ANNUAL, amount: 183000, doc: 2, description: "Shabana Khan — tiffin service" },
    ],
  },
  {
    key: "A15",
    person: 16,
    loc: 1,
    clerk: "clerk2",
    age: 9.1,
    declared: 264000,
    steps: [
      ["START", 1],
      ["FWD1", 4],
    ],
    docs: [ID("Identity card"), ADDR(), SAL(22000, FY, "Prakash & Co. Accountants (fictional)"), F16(264000), DECL(264000)],
    income: [
      salEntry(22000, 2, "Rahul Mishra — Prakash & Co. (fictional)", true),
      { source: IncomeSource.SALARY, period: IncomePeriod.ANNUAL, amount: 264000, doc: 3, description: "Rahul Mishra — Form 16" },
    ],
    ai: [{ task: AITask.DOCUMENT_ANALYSIS, at: "FWD1", feedback: AIFeedback.PARTIALLY_HELPFUL }],
  },
  {
    key: "A16",
    person: 14,
    loc: 4,
    clerk: "clerk",
    age: 16.4,
    declared: 210000,
    steps: [
      ["START", 2],
      ["FWD1", 9],
    ],
    docs: [ID("Identity card"), ADDR(), BUS(210000, "Plumbing contracts (fictional)"), DECL(210000)],
    income: [
      { source: IncomeSource.BUSINESS, period: IncomePeriod.ANNUAL, amount: 210000, doc: 2, description: "Nitin Gaikwad — plumbing work" },
    ],
  },
  {
    key: "A17",
    person: 15,
    loc: 6,
    clerk: "clerk2",
    age: 5.2,
    declared: 108000,
    steps: [
      ["START", 0.6],
      ["FWD1", 2],
    ],
    docs: [ID("Identity card"), ADDR(), PEN(9000), DECL(108000)],
    income: [{ source: IncomeSource.PENSION, period: IncomePeriod.MONTHLY, amount: 9000, doc: 2, description: "Lata Deshpande — pension" }],
  },
  // ---------------- FINAL_REVIEW ----------------
  {
    key: "A18",
    person: 17,
    loc: 2,
    clerk: "clerk",
    age: 10.2,
    declared: 192000,
    steps: [
      ["START", 0.5],
      ["FWD1", 3],
      ["FWD2", 6, "Income verified against salary certificate. No discrepancy."],
    ],
    docs: [ID("Identity card"), ADDR(), SAL(16000, FY, "City Care Nursing Home (fictional)"), DECL(192000)],
    income: [salEntry(16000, 2, "Pooja Salunkhe — City Care Nursing Home (fictional)", true)],
    ai: [
      { task: AITask.DOCUMENT_ANALYSIS, at: "FWD1", feedback: AIFeedback.HELPFUL },
      { task: AITask.INCOME_REVIEW, at: "FWD2", feedback: AIFeedback.HELPFUL },
    ],
  },
  {
    key: "A19",
    person: 18,
    loc: 5,
    clerk: "clerk",
    age: 12.5,
    declared: 220000,
    steps: [
      ["START", 1],
      ["FWD1", 4],
      [
        "FWD2",
        9,
        "Business income is Rs. 2,34,000 against declared Rs. 2,20,000. Applicant explained seasonal earnings in writing; difference noted.",
      ],
    ],
    docs: [ID("Identity card"), ADDR(), BUS(234000, "Two-wheeler repair shop (fictional)"), DECL(220000)],
    income: [
      { source: IncomeSource.BUSINESS, period: IncomePeriod.ANNUAL, amount: 234000, doc: 2, description: "Imran Qureshi — repair shop" },
    ],
    ai: [{ task: AITask.DOCUMENT_ANALYSIS, at: "FWD1" }],
  },
  {
    key: "A20",
    person: 19,
    loc: 3,
    clerk: "clerk",
    age: 11.3,
    declared: 114000,
    steps: [
      ["START", 0.5],
      ["RETURN", 1.5, "Self-declaration of income is missing. Please submit a signed self-declaration."],
      ["RESUBMIT", 4, "Applicant submitted the signed self-declaration."],
      ["FWD1", 5],
      ["FWD2", 8],
    ],
    docs: [ID("Identity card"), ADDR(), BUS(114000, "Daily-wage work record (fictional)"), DECL(114000)],
    returnChecks: [{ type: CheckType.SELF_DECLARATION, result: CheckResult.MISSING, remarks: "Not attached." }],
    income: [
      { source: IncomeSource.OTHER, period: IncomePeriod.ANNUAL, amount: 114000, doc: 2, description: "Swati Bhosale — daily wages" },
    ],
  },
  {
    key: "A21",
    person: 22,
    loc: 4,
    clerk: "clerk2",
    age: 9.2,
    declared: 150000,
    steps: [
      ["START", 0.7],
      ["FWD1", 3],
      ["FWD2", 6],
    ],
    docs: [ID("Identity card"), ADDR(), FARM(90000), SAL(5000, FY, "Seasonal nursery work (fictional)"), DECL(150000)],
    household: 5,
    income: [
      { source: IncomeSource.AGRICULTURE, period: IncomePeriod.ANNUAL, amount: 90000, doc: 2, description: "Baburao Sawant — farm income" },
      salEntry(5000, 3, "Baburao Sawant — seasonal nursery work"),
    ],
    ai: [{ task: AITask.DOCUMENT_ANALYSIS, at: "FWD1", feedback: AIFeedback.HELPFUL }],
  },
  // ---------------- RETURNED ----------------
  {
    key: "A22",
    person: 20,
    loc: 6,
    clerk: "clerk",
    age: 6.1,
    declared: 168000,
    steps: [
      ["START", 0.5],
      ["RETURN", 2, "No income evidence attached. Please submit a fishing income statement or other proof of income for the year."],
    ],
    docs: [ID("Identity card"), ADDR(), DECL(168000)],
    returnChecks: [{ type: CheckType.INCOME_PROOF, result: CheckResult.MISSING, remarks: "No income document attached." }],
  },
  {
    key: "A23",
    person: 21,
    loc: 1,
    clerk: "clerk",
    age: 9.3,
    declared: 120000,
    steps: [
      ["START", 0.5],
      ["FWD1", 3],
      [
        "RETURN",
        6,
        "Tuition income statement shows Rs. 1,62,000 against declared Rs. 1,20,000. Please clarify or correct the declared income.",
      ],
    ],
    docs: [ID("Identity card"), ADDR(), BUS(162000, "Home tuition classes (fictional)"), DECL(120000)],
    income: [
      {
        source: IncomeSource.BUSINESS,
        period: IncomePeriod.ANNUAL,
        amount: 162000,
        doc: 2,
        description: "Neha Kulkarni — tuition classes",
      },
    ],
  },
  {
    key: "A24",
    person: 23,
    loc: 0,
    clerk: "clerk2",
    age: 12.2,
    declared: 102000,
    steps: [
      ["START", 1],
      ["FWD1", 3],
      ["FWD2", 7],
      ["RETURN", 10, "Address proof is older than one year. Please submit a recent address proof."],
    ],
    docs: [ID("Identity card"), ADDR(), BUS(102000, "Fish stall (fictional)"), DECL(102000)],
    income: [
      { source: IncomeSource.BUSINESS, period: IncomePeriod.ANNUAL, amount: 102000, doc: 2, description: "Asha Mhatre — fish stall" },
    ],
  },
  // ---------------- APPROVED ----------------
  {
    key: "A25",
    person: 24,
    loc: 2,
    clerk: "clerk",
    age: 25,
    declared: 180000,
    steps: [
      ["START", 0.5],
      ["FWD1", 3],
      ["FWD2", 6],
      ["APPROVE", 9, "Verified at all stages. Income supported by business statement."],
    ],
    docs: [ID("Identity card"), ADDR(), BUS(180000, "Painting contracts (fictional)"), DECL(180000)],
    income: [
      { source: IncomeSource.BUSINESS, period: IncomePeriod.ANNUAL, amount: 180000, doc: 2, description: "Sachin Gawde — painting work" },
    ],
    ai: [
      { task: AITask.DOCUMENT_ANALYSIS, at: "FWD1", feedback: AIFeedback.HELPFUL },
      { task: AITask.INCOME_REVIEW, at: "FWD2", feedback: AIFeedback.HELPFUL },
      { task: AITask.CASE_SUMMARY, at: "APPROVE", feedback: AIFeedback.HELPFUL },
    ],
  },
  {
    key: "A26",
    person: 25,
    loc: 5,
    clerk: "clerk",
    age: 30,
    declared: 156000,
    steps: [
      ["START", 1],
      ["FWD1", 4],
      ["FWD2", 8],
      ["APPROVE", 11, "All documents verified. Approved."],
    ],
    docs: [ID("Identity card"), ADDR(), SAL(13000, FY, "Sunrise Garments (fictional)"), DECL(156000)],
    income: [salEntry(13000, 2, "Rukhsar Siddiqui — Sunrise Garments (fictional)", true)],
    ai: [
      { task: AITask.DOCUMENT_ANALYSIS, at: "FWD1", feedback: AIFeedback.PARTIALLY_HELPFUL },
      { task: AITask.CASE_SUMMARY, at: "APPROVE", feedback: AIFeedback.HELPFUL },
    ],
  },
  {
    key: "A27",
    person: 26,
    loc: 4,
    clerk: "clerk2",
    age: 20,
    declared: 144000,
    steps: [
      ["START", 2],
      ["FWD1", 6],
      ["FWD2", 10],
      ["APPROVE", 13, "Verified. Approved."],
    ],
    docs: [ID("Identity card"), ADDR(), SAL(12000, FY, "Shield Security Services (fictional)"), DECL(144000)],
    income: [salEntry(12000, 2, "Manoj Tiwari — Shield Security Services (fictional)")],
  },
  {
    key: "A28",
    person: 27,
    loc: 6,
    clerk: "clerk",
    age: 40,
    declared: 96000,
    steps: [
      ["START", 3],
      ["FWD1", 9],
      ["FWD2", 14],
      ["APPROVE", 17, "Approved after verification."],
    ],
    docs: [ID("Identity card"), ADDR(), SAL(8000, FY, "ICDS Anganwadi (fictional)"), DECL(96000)],
    income: [salEntry(8000, 2, "Shalini Kadam — honorarium")],
  },
  {
    key: "A29",
    person: 28,
    loc: 1,
    clerk: "clerk",
    age: 15,
    declared: 132000,
    steps: [
      ["START", 0.3],
      ["RETURN", 1, "Pension slip is for an earlier financial year. Please submit the slip for the requested year."],
      ["RESUBMIT", 2.5, "Updated pension slip received."],
      ["FWD1", 3.5],
      ["FWD2", 5],
      ["APPROVE", 7, "Pension income verified. Approved."],
    ],
    docs: [ID("Identity card"), ADDR(), PEN(11000), DECL(132000)],
    returnChecks: [{ type: CheckType.INCOME_PROOF, result: CheckResult.NEEDS_CLARIFICATION, remarks: "Slip is for the previous year." }],
    income: [
      { source: IncomeSource.PENSION, period: IncomePeriod.MONTHLY, amount: 11000, doc: 2, description: "Tukaram Jagtap — pension" },
    ],
    ai: [
      { task: AITask.DOCUMENT_ANALYSIS, at: "FWD1", feedback: AIFeedback.HELPFUL },
      { task: AITask.CASE_SUMMARY, at: "APPROVE", feedback: AIFeedback.NOT_HELPFUL },
    ],
  },
  // ---------------- REJECTED ----------------
  {
    key: "A30",
    person: 29,
    loc: 3,
    clerk: "clerk2",
    age: 22,
    declared: 120000,
    steps: [
      ["START", 1],
      ["FWD1", 4],
      ["FWD2", 8],
      [
        "REJECT",
        11,
        "Salary certificate shows Rs. 3,60,000 per year against declared Rs. 1,20,000. Applicant did not provide any explanation or correction when asked. Declared income is not supported by evidence.",
      ],
    ],
    docs: [ID("Identity card"), ADDR(), SAL(30000, FY, "Nexus Call Solutions (fictional)"), DECL(120000)],
    income: [salEntry(30000, 2, "Priyanka Dalvi — Nexus Call Solutions (fictional)")],
    ai: [{ task: AITask.DOCUMENT_ANALYSIS, at: "FWD1", feedback: AIFeedback.HELPFUL }],
  },
  {
    key: "A31",
    person: 30,
    loc: 0,
    clerk: "clerk",
    age: 35,
    declared: 84000,
    steps: [
      ["START", 2],
      ["FWD1", 6],
      ["FWD2", 10],
      [
        "REJECT",
        14,
        "Only income evidence submitted is for an earlier financial year; no evidence for the requested year despite reminder.",
      ],
    ],
    docs: [ID("Identity card"), ADDR(), { ...BUS(84000, "Carpentry work (fictional)"), fy: OLD_FY }, DECL(84000)],
    income: [
      {
        source: IncomeSource.BUSINESS,
        period: IncomePeriod.ANNUAL,
        amount: 84000,
        doc: 2,
        description: "Yogesh Lokhande — carpentry",
        fy: OLD_FY,
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// Builders
// ---------------------------------------------------------------------------
type Officers = Record<"clerk" | "clerk2" | "reviewer" | "officer" | "admin", { id: string; role: Role; name: string }>;

const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const at = (submitted: Date, days: number) => new Date(submitted.getTime() + days * DAY);
const ddmmyyyy = (d: Date) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;

async function seedUsers(): Promise<Officers> {
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const out = {} as Officers;
  for (const a of DEMO_ACCOUNTS) {
    const u = await db.user.create({
      data: { name: a.name, nameLocal: a.nameLocal, email: a.email, role: a.role, designation: a.designation, passwordHash, locale: "hi" },
    });
    out[a.key as keyof Officers] = { id: u.id, role: u.role, name: u.name };
  }
  return out;
}

async function seedApplication(spec: Spec, index: number, officers: Officers) {
  const [name, nameLocal, guardian, occupation] = PEOPLE[spec.person]!;
  const loc = LOCALITIES[spec.loc]!;
  const address = `Room ${10 + index * 3}, ${BUILDINGS[index % BUILDINGS.length]}, ${loc.street}, ${loc.area}, Mumbai`;
  const submittedAt = new Date(NOW.getTime() - spec.age * DAY - (index % 5) * 3_600_000);
  const clerk = officers[spec.clerk];
  const year = submittedAt.getFullYear();
  const referenceNumber = `RM-INC-${year}-${String(index + 1).padStart(6, "0")}`;

  const app = await db.application.create({
    data: {
      referenceNumber,
      applicantName: name,
      applicantNameLocal: nameLocal,
      guardianName: guardian,
      address,
      locality: loc.name,
      pincode: loc.pin,
      mobile: `90000${String(10000 + index * 37).slice(-5)}`,
      occupation,
      purpose: PURPOSES[index % PURPOSES.length]!,
      householdSize: spec.household ?? 3 + (index % 3),
      incomeYear: FY,
      declaredAnnualIncome: spec.declared * 100,
      feePaid: true,
      feeReceiptNumber: `DEMO-RCPT-${String(7000 + index)}`,
      status: ApplicationStatus.RECEIVED,
      assignedOfficerId: clerk.id,
      createdById: clerk.id,
      submittedAt,
      deadlineAt: computeDeadline(submittedAt),
      createdAt: submittedAt,
    },
  });

  const events: Prisma.WorkflowEventCreateManyInput[] = [];
  const ev = (e: Omit<Prisma.WorkflowEventCreateManyInput, "applicationId">) => events.push({ applicationId: app.id, ...e });
  ev({
    actorId: clerk.id,
    actorRole: Role.CLERK,
    action: WorkflowAction.CREATED,
    toStatus: ApplicationStatus.RECEIVED,
    createdAt: submittedAt,
    metadata: { referenceNumber, assignedTo: clerk.id },
  });

  // Documents (submitted with the application).
  const docRows: { id: string; spec: DocSpec; bytes: Buffer; mime: string }[] = [];
  for (const [i, d] of spec.docs.entries()) {
    const bytes = Buffer.from(
      await renderDemoDocument({
        kind: d.kind,
        name: d.name ?? name,
        address: d.address ?? `${address} ${loc.pin}`,
        financialYear: d.fy ?? FY,
        amount: d.amount,
        issuer: d.issuer,
        issueDate: ddmmyyyy(at(submittedAt, -10 - i)),
        seed: index * 10 + i + 1,
      }),
    );
    const storageKey = `applications/${app.id}/${randomUUID()}.pdf`;
    await store.put(storageKey, bytes, "application/pdf");
    const uploadedAt = new Date(submittedAt.getTime() + 60_000 * (i + 1));
    const doc = await db.document.create({
      data: {
        applicationId: app.id,
        category: d.category,
        title: d.title,
        fileName: `${d.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pdf`,
        mimeType: "application/pdf",
        fileSize: bytes.byteLength,
        storageKey,
        sha256: sha(bytes),
        uploadedById: clerk.id,
        uploadedAt,
      },
    });
    docRows.push({ id: doc.id, spec: d, bytes, mime: "application/pdf" });
    ev({
      actorId: clerk.id,
      actorRole: Role.CLERK,
      action: WorkflowAction.DOCUMENT_UPLOADED,
      createdAt: uploadedAt,
      metadata: { documentId: doc.id, title: d.title, category: d.category, version: 1 },
    });
  }

  // Replay the workflow.
  let status: ApplicationStatus = ApplicationStatus.RECEIVED;
  let assigned: string | null = clerk.id;
  let version = 1;
  let deadlineAt = computeDeadline(submittedAt);
  let completedAt: Date | null = null;
  let returnedFrom: ApplicationStatus | null = null;
  let resubmissions = 0;
  const stepTimes: Partial<Record<Step, Date>> = {};
  const checkRows = new Map<string, Prisma.VerificationCheckCreateManyInput>();
  const putCheck = (stage: Stage, type: CheckType, result: CheckResult, by: string, when: Date, remarks?: string) => {
    checkRows.set(`${stage}:${type}`, {
      applicationId: app.id,
      stage,
      checkType: type,
      result,
      remarks: remarks ?? null,
      verifiedById: by,
      verifiedAt: when,
    });
    ev({
      actorId: by,
      actorRole:
        stage === Stage.DOCUMENT_VERIFICATION ? Role.CLERK : stage === Stage.SECONDARY_REVIEW ? Role.REVIEWER : Role.APPROVING_OFFICER,
      action: WorkflowAction.CHECK_RECORDED,
      createdAt: when,
      remarks: remarks ?? null,
      metadata: { checkType: type, stage, from: CheckResult.PENDING, to: result },
    });
  };
  const verifyStage = (stage: Stage, by: string, when: Date) => {
    STAGE_CHECKS[stage].forEach((def, i) => {
      const k = `${stage}:${def.type}`;
      if (checkRows.get(k)?.result === CheckResult.VERIFIED) return;
      putCheck(stage, def.type, CheckResult.VERIFIED, by, new Date(when.getTime() - (STAGE_CHECKS[stage].length - i) * 120_000));
    });
  };

  for (const [step, day, remarks] of spec.steps) {
    const when = at(submittedAt, day);
    stepTimes[step] = when;
    const from = status;
    const actor =
      from === ApplicationStatus.SECONDARY_REVIEW ? officers.reviewer : from === ApplicationStatus.FINAL_REVIEW ? officers.officer : clerk;
    switch (step) {
      case "START":
        status = ApplicationStatus.DOCUMENT_VERIFICATION;
        ev({
          actorId: clerk.id,
          actorRole: Role.CLERK,
          action: WorkflowAction.VERIFICATION_STARTED,
          fromStatus: from,
          toStatus: status,
          createdAt: when,
          metadata: { command: "START_VERIFICATION" },
        });
        break;
      case "FWD1":
        verifyStage(Stage.DOCUMENT_VERIFICATION, clerk.id, when);
        for (const d of docRows) {
          await db.document.update({
            where: { id: d.id },
            data: { verificationStatus: DocumentStatus.VERIFIED, verifiedById: clerk.id, verifiedAt: when },
          });
        }
        status = ApplicationStatus.SECONDARY_REVIEW;
        assigned = officers.reviewer.id;
        ev({
          actorId: clerk.id,
          actorRole: Role.CLERK,
          action: WorkflowAction.FORWARDED,
          fromStatus: from,
          toStatus: status,
          remarks: remarks ?? null,
          createdAt: when,
          metadata: { command: "FORWARD", assignedTo: assigned },
        });
        break;
      case "FWD2":
        verifyStage(Stage.SECONDARY_REVIEW, officers.reviewer.id, when);
        status = ApplicationStatus.FINAL_REVIEW;
        assigned = officers.officer.id;
        ev({
          actorId: officers.reviewer.id,
          actorRole: Role.REVIEWER,
          action: WorkflowAction.FORWARDED,
          fromStatus: from,
          toStatus: status,
          remarks: remarks ?? null,
          createdAt: when,
          metadata: { command: "FORWARD", assignedTo: assigned },
        });
        break;
      case "APPROVE":
      case "REJECT": {
        if (step === "APPROVE") verifyStage(Stage.FINAL_REVIEW, officers.officer.id, when);
        status = step === "APPROVE" ? ApplicationStatus.APPROVED : ApplicationStatus.REJECTED;
        assigned = null;
        completedAt = when;
        ev({
          actorId: officers.officer.id,
          actorRole: Role.APPROVING_OFFICER,
          action: step === "APPROVE" ? WorkflowAction.APPROVED : WorkflowAction.REJECTED,
          fromStatus: from,
          toStatus: status,
          remarks: remarks ?? null,
          createdAt: when,
          metadata: { command: step },
        });
        await db.decision.create({
          data: {
            applicationId: app.id,
            type: step === "APPROVE" ? "APPROVED" : "REJECTED",
            reason: remarks ?? "",
            certificateNumber: step === "APPROVE" ? `DEMO-INC-${year}-${app.id.slice(-8).toUpperCase()}` : null,
            decidedById: officers.officer.id,
            decidedAt: when,
          },
        });
        break;
      }
      case "RETURN": {
        const stage =
          from === ApplicationStatus.DOCUMENT_VERIFICATION
            ? Stage.DOCUMENT_VERIFICATION
            : from === ApplicationStatus.SECONDARY_REVIEW
              ? Stage.SECONDARY_REVIEW
              : Stage.FINAL_REVIEW;
        for (const c of spec.returnChecks ?? []) putCheck(stage, c.type, c.result, actor.id, new Date(when.getTime() - 300_000), c.remarks);
        returnedFrom = from;
        status = ApplicationStatus.RETURNED;
        assigned = clerk.id;
        ev({
          actorId: actor.id,
          actorRole: actor.role,
          action: WorkflowAction.RETURNED,
          fromStatus: from,
          toStatus: status,
          remarks: remarks ?? null,
          createdAt: when,
          metadata: { command: "RETURN", assignedTo: clerk.id },
        });
        break;
      }
      case "RESUBMIT":
        for (const [k, row] of checkRows) {
          if (row.result === CheckResult.MISSING || row.result === CheckResult.NEEDS_CLARIFICATION)
            checkRows.set(k, { ...row, result: CheckResult.PENDING, verifiedById: null, verifiedAt: null });
        }
        status = ApplicationStatus.DOCUMENT_VERIFICATION;
        returnedFrom = null;
        resubmissions++;
        ev({
          actorId: clerk.id,
          actorRole: Role.CLERK,
          action: WorkflowAction.RESUBMITTED,
          fromStatus: ApplicationStatus.RETURNED,
          toStatus: status,
          remarks: remarks ?? null,
          createdAt: when,
          metadata: { command: "RESUBMIT", corrections: spec.corrections ?? {}, previousDeadline: deadlineAt.toISOString() },
        });
        deadlineAt = computeDeadline(when);
        break;
    }
    version++;
  }

  // Checks partially recorded on the current stage.
  const lastStepAt = spec.steps.length ? at(submittedAt, spec.steps[spec.steps.length - 1]![1]) : submittedAt;
  for (const [i, c] of (spec.partialChecks ?? []).entries()) {
    putCheck(Stage.DOCUMENT_VERIFICATION, c.type, c.result, clerk.id, new Date(lastStepAt.getTime() + (i + 1) * 3_600_000), c.remarks);
  }
  // Every application has its first-stage checklist rows; later stages get rows when reached.
  const reached: Stage[] = [Stage.DOCUMENT_VERIFICATION];
  if (spec.steps.some(([s]) => s === "FWD1")) reached.push(Stage.SECONDARY_REVIEW);
  if (spec.steps.some(([s]) => s === "FWD2")) reached.push(Stage.FINAL_REVIEW);
  for (const stage of reached) {
    for (const def of STAGE_CHECKS[stage]) {
      const k = `${stage}:${def.type}`;
      if (!checkRows.has(k)) checkRows.set(k, { applicationId: app.id, stage, checkType: def.type, result: CheckResult.PENDING });
    }
  }
  await db.verificationCheck.createMany({ data: [...checkRows.values()] });

  // Income ledger.
  const incomeRows: Prisma.IncomeEntryCreateManyInput[] = [];
  const entryAt = stepTimes.FWD1 ? new Date(stepTimes.FWD1.getTime() - 900_000) : lastStepAt;
  for (const inc of spec.income ?? []) {
    const fromAI = (inc as { ai?: boolean }).ai === true;
    incomeRows.push({
      applicationId: app.id,
      documentId: docRows[inc.doc]?.id ?? null,
      source: inc.source,
      description: inc.description,
      period: inc.period,
      amount: inc.amount * 100,
      financialYear: inc.fy ?? FY,
      origin: fromAI ? EntryOrigin.AI_SUGGESTED : EntryOrigin.OFFICER_ENTERED,
      createdById: clerk.id,
      createdAt: entryAt,
    });
    ev({
      actorId: clerk.id,
      actorRole: Role.CLERK,
      action: WorkflowAction.INCOME_ENTRY_ADDED,
      createdAt: entryAt,
      metadata: {
        source: inc.source,
        period: inc.period,
        amount: inc.amount * 100,
        financialYear: inc.fy ?? FY,
        origin: fromAI ? "AI_SUGGESTED" : "OFFICER_ENTERED",
      },
    });
  }
  if (incomeRows.length) await db.incomeEntry.createMany({ data: incomeRows });

  // Assistance results produced by the deterministic demo engine on the actual documents.
  const facts: ApplicationFacts = {
    referenceNumber,
    applicantName: name,
    address,
    locality: loc.name,
    pincode: loc.pin,
    occupation,
    purpose: PURPOSES[index % PURPOSES.length]!,
    householdSize: spec.household ?? 3 + (index % 3),
    incomeYear: FY,
    declaredAnnualIncomeRupees: spec.declared,
  };
  const documentRefs = Object.fromEntries(
    docRows.map((d, i) => [`D${i + 1}`, { id: d.id, title: d.spec.title, version: 1, category: d.spec.category }]),
  );
  const docVersions = docRows.map((d) => ({ id: d.id, sha256: sha(d.bytes), version: 1 }));
  const assessment = assessIncome(
    spec.declared * 100,
    FY,
    incomeRows.map((r, i) => ({
      id: `E${i}`,
      source: r.source,
      description: r.description,
      period: r.period,
      amount: r.amount,
      financialYear: r.financialYear,
    })),
  );
  const assessmentFacts = {
    status: assessment.status,
    declaredAnnualRupees: paiseToRupees(assessment.declaredAnnual),
    supportedAnnualRupees: paiseToRupees(assessment.supportedAnnual),
    differenceRupees: paiseToRupees(assessment.difference),
    differencePercent: assessment.differenceBasisPoints === null ? null : assessment.differenceBasisPoints / 100,
  };

  for (const a of spec.ai ?? []) {
    const when = a.at === "NOW" ? new Date(lastStepAt.getTime() + 2 * 3_600_000) : new Date(stepTimes[a.at]!.getTime() - 1_800_000);
    const stage =
      a.task === AITask.DOCUMENT_ANALYSIS
        ? Stage.DOCUMENT_VERIFICATION
        : a.task === AITask.INCOME_REVIEW
          ? Stage.SECONDARY_REVIEW
          : Stage.FINAL_REVIEW;
    const by = stage === Stage.DOCUMENT_VERIFICATION ? clerk : stage === Stage.SECONDARY_REVIEW ? officers.reviewer : officers.officer;
    let data: unknown;
    if (a.task === AITask.DOCUMENT_ANALYSIS) {
      const missing = ["IDENTITY_PROOF", "ADDRESS_PROOF", "INCOME_PROOF", "SELF_DECLARATION"].filter(
        (c) => !docRows.some((d) => d.spec.category === c),
      );
      data = await engine.analyzeDocuments({
        locale: "hi",
        application: facts,
        documents: docRows.map((d, i) => ({
          ref: `D${i + 1}`,
          title: d.spec.title,
          category: d.spec.category,
          mimeType: d.mime,
          bytes: d.bytes,
        })),
        missingCategories: missing,
      });
    } else if (a.task === AITask.INCOME_REVIEW) {
      data = await engine.reviewIncome({
        locale: "hi",
        application: facts,
        assessment: assessmentFacts,
        lines: assessment.lines.map((l, i) => ({
          ref: `E${i + 1}`,
          source: l.source,
          description: l.description,
          period: incomeRows[i]!.period,
          amountRupees: incomeRows[i]!.amount / 100,
          annualRupees: l.annualAmount / 100,
          financialYear: incomeRows[i]!.financialYear,
          counted: l.counted,
          flags: l.flags,
          documentTitle: null,
        })),
        clerkRemarks: [],
      });
    } else {
      data = await engine.summariseCase({
        locale: "hi",
        application: facts,
        checks: [...checkRows.values()].map((c) => ({
          stage: c.stage,
          checkType: c.checkType,
          result: c.result ?? "PENDING",
          remarks: c.remarks ?? null,
        })),
        documents: docRows.map((d, i) => ({
          ref: `D${i + 1}`,
          title: d.spec.title,
          category: d.spec.category,
          status: "VERIFIED",
          remarks: null,
        })),
        income: assessmentFacts,
        returnCount: spec.steps.filter(([s]) => s === "RETURN").length,
        latestFindings: [],
      });
    }
    const analysis = await db.aIAnalysis.create({
      data: {
        applicationId: app.id,
        stage,
        task: a.task,
        provider: engine.provider,
        model: engine.model,
        inputFingerprint: createHash("sha256").update(`${app.id}:${a.task}:${when.toISOString()}`).digest("hex"),
        inputDocumentVersions: docVersions,
        status: AIStatus.SUCCEEDED,
        result: {
          locale: "hi",
          documentRefs,
          data,
          computed: a.task === AITask.DOCUMENT_ANALYSIS ? undefined : assessment,
        } as unknown as Prisma.InputJsonValue,
        latencyMs: 180 + (index % 7) * 40,
        createdById: by.id,
        createdAt: when,
        completedAt: new Date(when.getTime() + 400),
        feedback: a.feedback ?? null,
        feedbackById: a.feedback ? by.id : null,
        feedbackAt: a.feedback ? new Date(when.getTime() + 600_000) : null,
      },
    });
    ev({
      actorId: by.id,
      actorRole: by.role,
      action: WorkflowAction.AI_ANALYSIS_COMPLETED,
      createdAt: new Date(when.getTime() + 400),
      metadata: { analysisId: analysis.id, task: a.task, provider: engine.provider, model: engine.model, errorCode: null },
    });
    if (a.feedback)
      ev({
        actorId: by.id,
        actorRole: by.role,
        action: WorkflowAction.AI_FEEDBACK_RECORDED,
        createdAt: new Date(when.getTime() + 600_000),
        metadata: { analysisId: analysis.id, task: a.task, feedback: a.feedback },
      });
  }

  if (spec.aiFailure) {
    // Scenario: the AI service was unavailable when the clerk asked for help.
    const when = new Date(lastStepAt.getTime() + 3_600_000);
    const analysis = await db.aIAnalysis.create({
      data: {
        applicationId: app.id,
        stage: Stage.DOCUMENT_VERIFICATION,
        task: AITask.DOCUMENT_ANALYSIS,
        provider: engine.provider,
        model: engine.model,
        inputFingerprint: createHash("sha256").update(`${app.id}:failed`).digest("hex"),
        inputDocumentVersions: docVersions,
        status: AIStatus.FAILED,
        errorCode: "UNAVAILABLE",
        latencyMs: 45000,
        createdById: clerk.id,
        createdAt: when,
        completedAt: new Date(when.getTime() + 45000),
      },
    });
    ev({
      actorId: clerk.id,
      actorRole: Role.CLERK,
      action: WorkflowAction.AI_ANALYSIS_FAILED,
      createdAt: new Date(when.getTime() + 45000),
      metadata: {
        analysisId: analysis.id,
        task: AITask.DOCUMENT_ANALYSIS,
        provider: engine.provider,
        model: engine.model,
        errorCode: "UNAVAILABLE",
      },
    });
  }

  // Never let seeded history lie in the future.
  for (const e of events) {
    const t = new Date(e.createdAt as Date);
    if (t.getTime() > NOW.getTime()) e.createdAt = new Date(NOW.getTime() - 60_000);
  }
  events.sort((a, b) => new Date(a.createdAt as Date).getTime() - new Date(b.createdAt as Date).getTime());
  await db.workflowEvent.createMany({ data: events });

  await db.application.update({
    where: { id: app.id },
    data: {
      status,
      assignedOfficerId: assigned,
      version,
      deadlineAt,
      completedAt,
      returnedFromStatus: returnedFrom,
      resubmissionCount: resubmissions,
    },
  });
}

async function main() {
  console.log(`Seeding demo data (income year ${FY})…`);
  // TRUNCATE bypasses the append-only row triggers; it is only ever used here and in tests.
  await db.$executeRawUnsafe(
    'TRUNCATE "WorkflowEvent","Decision","AIAnalysis","IncomeEntry","VerificationCheck","Document","Application","Session","AuthAttempt","User" RESTART IDENTITY CASCADE',
  );
  if (store instanceof SupabaseStorage) await store.ensurePrivateBucket();

  const officers = await seedUsers();
  for (const [i, spec] of SPECS.entries()) {
    await seedApplication(spec, Number(spec.key.slice(1)) - 1, officers);
    process.stdout.write(i % 8 === 7 ? ".\n" : ".");
  }
  console.log(`\nSeeded ${DEMO_ACCOUNTS.length} demo accounts and ${SPECS.length} applications.`);
  console.log(`Demo password for all accounts: ${DEMO_PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
