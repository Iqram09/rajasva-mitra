/**
 * Input schemas shared by client forms (React Hook Form) and server actions.
 * Error messages are translation keys under `validation.*`, never display text.
 */
import { z } from "zod";
import {
  AIFeedback,
  AITask,
  CheckResult,
  CheckType,
  DocumentCategory,
  DocumentStatus,
  IncomePeriod,
  IncomeSource,
  Role,
} from "@/generated/prisma/enums";
import { WORKFLOW_COMMANDS, MIN_REASON_LENGTH } from "@/lib/workflow/machine";
import { MAX_AMOUNT_PAISE, PAISE_PER_RUPEE } from "@/lib/income";

export const LOCALITIES = ["Jogeshwari", "Andheri", "Goregaon", "Malad", "Borivali", "Kurla", "Bandra"] as const;

const id = z.string().min(1).max(40);
const text = (max: number) => z.string().trim().max(max, { error: "tooLong" });
const requiredText = (max: number) => text(max).min(1, { error: "required" });

/** "2025-26" style financial year where the suffix is the following year. */
export const financialYear = z
  .string()
  .regex(/^\d{4}-\d{2}$/, { error: "financialYear" })
  .refine(
    (v) => {
      const start = Number(v.slice(0, 4));
      return (start + 1) % 100 === Number(v.slice(5));
    },
    { error: "financialYear" },
  );

/** Rupee amount entered by an officer; converted to paise on the server. */
export const rupees = z.coerce
  .number({ error: "number" })
  .min(0, { error: "nonNegative" })
  .max(MAX_AMOUNT_PAISE / PAISE_PER_RUPEE, { error: "tooLarge" });

export const LoginSchema = z.object({
  email: z.string().trim().toLowerCase().email({ error: "email" }).max(200),
  password: z.string().min(1, { error: "required" }).max(200),
});

export const TransitionSchema = z.object({
  applicationId: id,
  command: z.enum(WORKFLOW_COMMANDS),
  expectedVersion: z.coerce.number().int().min(1),
  reason: text(2000).optional(),
  confirmed: z.boolean().optional(),
  corrections: z
    .object({
      applicantName: requiredText(120).optional(),
      address: requiredText(300).optional(),
      occupation: requiredText(120).optional(),
      declaredAnnualIncome: rupees.optional(),
    })
    .optional(),
});
export type TransitionInput = z.infer<typeof TransitionSchema>;

export const ReasonSchema = z.string().trim().min(MIN_REASON_LENGTH, { error: "reasonTooShort" }).max(2000);

export const RecordCheckSchema = z.object({
  applicationId: id,
  checkType: z.enum(CheckType),
  result: z.enum(CheckResult),
  remarks: text(1000).optional(),
  documentId: id.optional().nullable(),
});
export type RecordCheckInput = z.infer<typeof RecordCheckSchema>;

export const DocumentStatusSchema = z.object({
  documentId: id,
  status: z.enum(DocumentStatus),
  remarks: text(1000).optional(),
});

export const UploadMetaSchema = z.object({
  applicationId: id,
  category: z.enum(DocumentCategory),
  title: requiredText(120),
  replacesId: id.optional().nullable(),
});

export const IncomeEntrySchema = z.object({
  applicationId: id,
  source: z.enum(IncomeSource),
  description: requiredText(200),
  period: z.enum(IncomePeriod),
  amountRupees: rupees.refine((v) => v > 0, { error: "positive" }),
  financialYear,
  documentId: id.optional().nullable(),
  aiAnalysisId: id.optional().nullable(),
});
export type IncomeEntryInput = z.infer<typeof IncomeEntrySchema>;

export const CreateApplicationSchema = z.object({
  applicantName: requiredText(120),
  applicantNameLocal: text(120).optional(),
  guardianName: requiredText(120),
  address: requiredText(300),
  locality: z.enum(LOCALITIES, { error: "required" }),
  pincode: z
    .string()
    .trim()
    .regex(/^4\d{5}$/, { error: "pincode" }),
  mobile: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, { error: "mobile" }),
  occupation: requiredText(120),
  purpose: requiredText(200),
  householdSize: z.coerce.number({ error: "number" }).int().min(1, { error: "positive" }).max(30, { error: "tooLarge" }),
  incomeYear: financialYear,
  declaredAnnualIncome: rupees,
  feeReceiptNumber: text(40).optional(),
});
export type CreateApplicationInput = z.infer<typeof CreateApplicationSchema>;

export const AIRequestSchema = z.object({
  applicationId: id,
  task: z.enum(AITask),
  /** Only for DRAFT_REMARKS: what the remarks are for and the officer's own notes. */
  purpose: z.enum(["RETURN", "REJECT", "APPROVE", "FORWARD"]).optional(),
  notes: text(1000).optional(),
  force: z.boolean().optional(),
});
export type AIRequestInput = z.infer<typeof AIRequestSchema>;

export const AIFeedbackSchema = z.object({
  analysisId: id,
  feedback: z.enum(AIFeedback),
  note: text(500).optional(),
});

export const ReassignSchema = z.object({
  applicationId: id,
  officerId: id,
  expectedVersion: z.coerce.number().int().min(1),
});

export const CreateUserSchema = z.object({
  name: requiredText(120),
  email: z.string().trim().toLowerCase().email({ error: "email" }).max(200),
  role: z.enum(Role),
  designation: requiredText(120),
  password: z
    .string()
    .min(10, { error: "passwordLength" })
    .max(200)
    .regex(/[A-Za-z]/, { error: "passwordComplexity" })
    .regex(/\d/, { error: "passwordComplexity" }),
});

export const ListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.string().optional(),
  priority: z.enum(["OVERDUE", "URGENT", "HIGH", "NORMAL"]).optional(),
  assignee: z.string().max(40).optional(),
  locality: z.string().max(40).optional(),
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  sort: z.enum(["deadline", "submitted", "reference", "name", "status"]).default("deadline"),
  dir: z.enum(["asc", "desc"]).default("asc"),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});
export type ListQuery = z.infer<typeof ListQuerySchema>;
