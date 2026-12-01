import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { isAppError } from "@/lib/errors";
import { formatINR } from "@/lib/format";
import { renderDemoCertificate } from "@/lib/pdf/demo-certificate";
import { assertCanView } from "@/services/access";
import { assessIncome } from "@/lib/income";

export const dynamic = "force-dynamic";

/** Watermarked demonstration certificate for an APPROVED application. */
export async function GET(_req: Request, ctx: RouteContext<"/api/applications/[id]/certificate">) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  const { id } = await ctx.params;
  try {
    await assertCanView(user, id);
  } catch (e) {
    if (isAppError(e)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    throw e;
  }
  const app = await db.application.findUnique({
    where: { id },
    include: { decision: { include: { decidedBy: true } }, incomeEntries: { where: { removedAt: null } } },
  });
  if (!app?.decision || app.decision.type !== "APPROVED" || !app.decision.certificateNumber) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
  const verified = assessIncome(app.declaredAnnualIncome, app.incomeYear, app.incomeEntries);
  const amount = verified.status === "NO_EVIDENCE" ? app.declaredAnnualIncome : verified.supportedAnnual;
  const bytes = await renderDemoCertificate({
    certificateNumber: app.decision.certificateNumber,
    referenceNumber: app.referenceNumber,
    applicantName: app.applicantName,
    guardianName: app.guardianName,
    address: `${app.address}, ${app.locality} ${app.pincode}`,
    incomeYear: app.incomeYear,
    annualIncomeText: formatINR("en", amount).replace("₹", "Rs. "),
    decidedBy: app.decision.decidedBy.name,
    designation: app.decision.decidedBy.designation,
    decidedAt: app.decision.decidedAt.toISOString().slice(0, 10),
  });
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="DEMO-${app.referenceNumber}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
