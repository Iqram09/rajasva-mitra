import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { STAGE_CHECKS } from "@/lib/workflow/checks";
import type { Actor } from "@/lib/auth/permissions";
import { CheckResult, Role, type Stage } from "@/generated/prisma/enums";
import { createApplication } from "@/services/applications";
import { recordCheck } from "@/services/stage-work";
import { performTransition } from "@/services/workflow";
import type { CreateApplicationInput } from "@/lib/validation/schemas";

export const PASSWORD = "Test@123456";

export async function resetDb() {
  await db.$executeRawUnsafe(
    'TRUNCATE "WorkflowEvent","Decision","AIAnalysis","IncomeEntry","VerificationCheck","Document","Application","Session","AuthAttempt","User" RESTART IDENTITY CASCADE',
  );
}

let hash: string | undefined;

export async function createOfficers() {
  hash ??= await hashPassword(PASSWORD);
  const mk = (email: string, role: Role, name: string) =>
    db.user.create({ data: { email, role, name, designation: role, passwordHash: hash! }, select: { id: true, role: true, email: true } });
  return {
    clerk: await mk("clerk@test.example", Role.CLERK, "A Clerk"),
    clerk2: await mk("clerk2@test.example", Role.CLERK, "B Clerk"),
    reviewer: await mk("reviewer@test.example", Role.REVIEWER, "Reviewer"),
    officer: await mk("officer@test.example", Role.APPROVING_OFFICER, "Officer"),
    admin: await mk("admin@test.example", Role.ADMIN, "Admin"),
  };
}
export type Officers = Awaited<ReturnType<typeof createOfficers>>;

export const APP_INPUT: CreateApplicationInput = {
  applicantName: "Test Applicant",
  guardianName: "Test Guardian",
  address: "Room 1, Demo Building, Station Road, Andheri (East)",
  locality: "Andheri",
  pincode: "400069",
  mobile: "9000012345",
  occupation: "Tailor",
  purpose: "Scholarship",
  householdSize: 4,
  incomeYear: "2025-26",
  declaredAnnualIncome: 240000,
};

export async function version(id: string) {
  return (await db.application.findUniqueOrThrow({ where: { id }, select: { version: true } })).version;
}

export async function completeStage(actor: Actor, applicationId: string, stage: Stage) {
  for (const d of STAGE_CHECKS[stage]) {
    await recordCheck(actor, { applicationId, checkType: d.type, result: CheckResult.VERIFIED });
  }
}

/** Creates an application and moves it to `target` through the real services. */
export async function appAt(o: Officers, target: "RECEIVED" | "DOCUMENT_VERIFICATION" | "SECONDARY_REVIEW" | "FINAL_REVIEW") {
  const app = await createApplication(o.clerk, APP_INPUT);
  if (target === "RECEIVED") return app.id;
  await performTransition(o.clerk, { applicationId: app.id, command: "START_VERIFICATION", expectedVersion: await version(app.id) });
  if (target === "DOCUMENT_VERIFICATION") return app.id;
  await completeStage(o.clerk, app.id, "DOCUMENT_VERIFICATION");
  await performTransition(o.clerk, { applicationId: app.id, command: "FORWARD", expectedVersion: await version(app.id) });
  if (target === "SECONDARY_REVIEW") return app.id;
  await completeStage(o.reviewer, app.id, "SECONDARY_REVIEW");
  await performTransition(o.reviewer, { applicationId: app.id, command: "FORWARD", expectedVersion: await version(app.id) });
  return app.id;
}
