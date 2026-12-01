import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ArrowLeft, Bot, ClipboardCheck, FileText, Gavel, History, Info, RotateCcw, UserRound, Wallet } from "lucide-react";
import { cn } from "cn";
import { PriorityBadge, StatusBadge } from "@/components/common/badges";
import { Field, Panel } from "@/components/common/page";
import { AIPanel, type AnalysisView, type StoredResultView } from "@/components/ai/ai-panel";
import { displayName } from "@/components/applications/app-link-row";
import { DocumentWorkspace } from "@/components/documents/document-workspace";
import { IncomeLedger } from "@/components/income/income-ledger";
import { ActionPanel } from "@/components/workflow/action-panel";
import { Checklist } from "@/components/workflow/checklist";
import { ReassignButton } from "@/components/workflow/reassign";
import { WorkflowStepper } from "@/components/workflow/stepper";
import { Timeline } from "@/components/workflow/timeline";
import { Link } from "@/i18n/navigation";
import { aiMode } from "@/lib/ai";
import { requireUser } from "@/lib/auth/guards";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { assertCanView } from "@/services/access";
import { env } from "@/lib/env";
import { isAppError } from "@/lib/errors";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";
import { responsibleRole } from "@/lib/workflow/machine";
import { getApplicationDetail, listOfficers } from "@/services/applications";
import { STAGE_TASKS } from "@/services/ai";
import type { AITask, Stage } from "@/generated/prisma/enums";

/** AI assistance runs as server actions on this route; allow for provider latency (AI_TIMEOUT_MS). */
export const maxDuration = 60;

export async function generateMetadata({ params }: PageProps<"/[locale]/applications/[id]">): Promise<Metadata> {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return {};
  try {
    await assertCanView(user, id);
    const app = await db.application.findUnique({ where: { id }, select: { referenceNumber: true } });
    return { title: app?.referenceNumber };
  } catch {
    return {};
  }
}

async function load(id: string) {
  const user = await requireUser();
  try {
    return { user, detail: await getApplicationDetail(user, id) };
  } catch (e) {
    if (isAppError(e) && e.code === "NOT_FOUND") notFound();
    throw e;
  }
}

export default async function ApplicationDetailPage({ params }: PageProps<"/[locale]/applications/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const { user, detail } = await load(id);
  const t = await getTranslations();
  const { app, priority, currentStage, checklists, income, commands, permissions } = detail;

  const mode = aiMode();
  const desk = responsibleRole(app.status);
  const officers = permissions.canReassign && desk ? (await listOfficers()).filter((o) => o.role === desk) : [];
  const aiTasks: AITask[] = currentStage ? STAGE_TASKS[currentStage].filter((x) => x !== "DRAFT_REMARKS") : [];
  const analyses: AnalysisView[] = app.analyses.map((a) => ({
    id: a.id,
    task: a.task,
    stage: a.stage,
    provider: a.provider,
    model: a.model,
    status: a.status,
    errorCode: a.errorCode,
    createdAt: a.createdAt,
    createdBy: a.createdBy,
    result: (a.result as unknown as StoredResultView | null) ?? null,
    feedback: a.feedback,
  }));
  const shownAnalyses = analyses.filter((a) => a.status !== "PENDING");
  const otherStages = checklists.filter((c) => c.stage !== currentStage && c.checks.some((x) => x.result !== "PENDING"));
  const reason = priority.reasons;

  const sections = [
    { id: "overview", label: t("detail.tabs.overview"), Icon: UserRound },
    { id: "documents", label: t("detail.tabs.documents"), Icon: FileText },
    { id: "verification", label: t("detail.tabs.verification"), Icon: ClipboardCheck },
    { id: "ai", label: t("detail.tabs.ai"), Icon: Bot },
    { id: "history", label: t("detail.tabs.history"), Icon: History },
  ];

  return (
    <div className="space-y-4">
      <Link href="/applications" className="text-brand inline-flex min-h-9 items-center gap-1 text-sm hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> {t("common.backToList")}
      </Link>

      {/* Header */}
      <header
        className="bg-card rounded-lg border p-4"
        data-testid="application-header"
        data-status={app.status}
        data-version={app.version}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-muted-foreground font-mono text-sm" data-testid="reference-number">
              {app.referenceNumber}
            </p>
            <h1 className="text-navy text-xl font-semibold sm:text-2xl">{displayName(locale, app)}</h1>
            {app.applicantNameLocal && locale !== "en" && <p className="text-muted-foreground text-sm">{app.applicantName}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={app.status} className="text-sm" />
            <PriorityBadge level={priority.level} className="text-sm" />
          </div>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-3 border-t pt-3 sm:grid-cols-4">
          <Field label={t("detail.submitted")}>{formatDate(locale, app.submittedAt)}</Field>
          <Field label={t("detail.deadline")}>
            <span className={cn(priority.level === "OVERDUE" && "text-danger font-medium")}>{formatDate(locale, app.deadlineAt)}</span>
            {priority.level !== "CLOSED" && priority.level !== "WAITING" && (
              <span className="text-muted-foreground block text-xs">
                {priority.daysRemaining < 0
                  ? t("time.daysOverdue", { days: -priority.daysRemaining })
                  : t("time.daysLeft", { days: priority.daysRemaining })}
              </span>
            )}
          </Field>
          <Field label={t("detail.assigned")}>
            {app.assignedOfficer ? (
              <>
                {app.assignedOfficer.name}
                <span className="text-muted-foreground block text-xs">{t(`roles.${app.assignedOfficer.role}`)}</span>
              </>
            ) : (
              <span className="text-muted-foreground">{t("common.unassigned")}</span>
            )}
            {permissions.canReassign && desk && officers.length > 0 && (
              <div className="mt-1">
                <ReassignButton
                  applicationId={app.id}
                  version={app.version}
                  role={desk}
                  officers={officers}
                  currentId={app.assignedOfficerId}
                />
              </div>
            )}
          </Field>
          <Field label={t("priority.label")}>
            <details>
              <summary className="text-brand cursor-pointer text-sm">{t("priority.why")}</summary>
              <ul className="text-muted-foreground mt-1 list-disc pl-4 text-xs" data-testid="priority-reasons">
                {reason.map((r, i) => (
                  <li key={i}>{t(`priority.reason.${r.code}`, r as never)}</li>
                ))}
              </ul>
              <p className="text-muted-foreground mt-1 text-xs">{t("priority.rules")}</p>
            </details>
          </Field>
        </dl>
      </header>

      <WorkflowStepper status={app.status} returnedFrom={app.returnedFromStatus} events={app.events} />

      {app.status === "RETURNED" && app.returnedFromStatus && (
        <p
          className="bg-warning-soft text-warning-text flex items-start gap-2 rounded-lg border border-amber-300 px-4 py-3 text-sm"
          role="status"
        >
          <RotateCcw className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t("detail.returnedBanner", { stage: t(`status.${app.returnedFromStatus}`) })}
        </p>
      )}

      {/* Section shortcuts for small screens */}
      <nav
        aria-label={t("nav.mainNavigation")}
        className="bg-background/95 sticky top-14 z-20 -mx-3 flex gap-1.5 overflow-x-auto border-y px-3 py-2 backdrop-blur lg:hidden"
      >
        {[{ id: "actions", label: t("actions.title"), Icon: Gavel }, ...sections].map((s) => (
          <a
            key={s.id}
            href={`#${s.id}`}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border bg-white px-3 text-sm"
          >
            <s.Icon className="size-4" aria-hidden /> {s.label}
          </a>
        ))}
      </nav>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
        {/* Right rail first in DOM order on mobile so actions are easy to reach */}
        <div className="space-y-4 lg:sticky lg:top-20 lg:order-2">
          <Panel id="actions" title={t("actions.title")} icon={Gavel}>
            {app.decision ? (
              <div className="space-y-2 text-sm" data-testid="decision">
                <StatusBadge status={app.status} />
                <p>{t("detail.decisionBy", { name: app.decision.decidedBy.name, date: formatDateTime(locale, app.decision.decidedAt) })}</p>
                <p className="bg-muted/60 rounded-md p-2.5 whitespace-pre-line">{app.decision.reason}</p>
                {app.decision.certificateNumber && (
                  <>
                    <p className="font-mono text-xs">{t("detail.certificate", { number: app.decision.certificateNumber })}</p>
                    <a
                      href={`/api/applications/${app.id}/certificate`}
                      className="text-brand hover:bg-muted inline-flex min-h-10 items-center gap-1.5 rounded-md border px-3 text-sm font-medium"
                    >
                      <FileText className="size-4" aria-hidden /> {t("detail.downloadCertificate")}
                    </a>
                  </>
                )}
              </div>
            ) : (
              <ActionPanel
                applicationId={app.id}
                version={app.version}
                status={app.status}
                commands={commands}
                canDraftWithAI={permissions.canRequestAI && mode !== "disabled"}
              />
            )}
          </Panel>

          <Panel id="ai" title={t("ai.title")} icon={Bot}>
            {currentStage ? (
              <AIPanel
                applicationId={app.id}
                mode={mode}
                model={env().GEMINI_MODEL}
                tasks={aiTasks}
                canRequest={permissions.canRequestAI}
                canWork={permissions.canWork}
                analyses={shownAnalyses}
                incomeYear={app.incomeYear}
              />
            ) : (
              <AIPanel
                applicationId={app.id}
                mode={mode}
                model={env().GEMINI_MODEL}
                tasks={[]}
                canRequest={false}
                canWork={false}
                analyses={shownAnalyses}
                incomeYear={app.incomeYear}
              />
            )}
          </Panel>
        </div>

        <div className="space-y-4 lg:order-1">
          <Panel id="overview" title={t("detail.applicant")} icon={UserRound}>
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <Field label={t("detail.name")}>
                {app.applicantName}
                {app.applicantNameLocal && <span className="text-muted-foreground block">{app.applicantNameLocal}</span>}
              </Field>
              <Field label={t("detail.guardian")}>{app.guardianName}</Field>
              <Field label={t("detail.occupation")}>{app.occupation}</Field>
              <Field label={t("detail.address")} className="sm:col-span-2">
                {app.address}
              </Field>
              <Field label={t("detail.locality")}>
                {app.locality} · {app.pincode}
              </Field>
              <Field label={t("detail.mobile")}>{app.mobile.replace(/^(\d{2})\d{5}(\d{3})$/, "$1•••••$2")}</Field>
              <Field label={t("detail.household")}>{app.householdSize}</Field>
              <Field label={t("detail.purpose")}>{app.purpose}</Field>
              <Field label={t("detail.incomeYear")}>{app.incomeYear}</Field>
              <Field label={t("detail.declaredIncome")}>
                <span className="font-semibold tabular-nums">{formatINR(locale, app.declaredAnnualIncome)}</span>
              </Field>
              <Field label={t("detail.fee")}>
                {app.feePaid ? t("detail.feePaid", { receipt: app.feeReceiptNumber ?? "—" }) : t("detail.feeUnpaid")}
              </Field>
              <Field label={t("detail.resubmissions")}>{app.resubmissionCount}</Field>
            </dl>
          </Panel>

          <Panel id="documents" title={t("documents.title")} icon={FileText}>
            <DocumentWorkspace
              applicationId={app.id}
              documents={app.documents}
              canWork={permissions.canWork}
              canUpload={permissions.canUpload}
            />
          </Panel>

          <Panel
            id="verification"
            title={currentStage ? t("checklist.title", { stage: t(`stage.${currentStage}`) }) : t("detail.tabs.verification")}
            icon={ClipboardCheck}
          >
            {currentStage ? (
              <Checklist
                applicationId={app.id}
                stage={currentStage}
                checks={checklists.find((c) => c.stage === currentStage)!.checks}
                editable={permissions.canWork}
              />
            ) : (
              <p className="text-muted-foreground flex items-center gap-2 text-sm">
                <Info className="size-4" aria-hidden />
                {t("checklist.notStarted")}
              </p>
            )}
            {otherStages.length > 0 && (
              <details className="mt-3 rounded-md border px-3 py-2" open={!currentStage}>
                <summary className="min-h-9 cursor-pointer py-1 text-sm font-medium">{t("checklist.otherStages")}</summary>
                {otherStages.map((c) => (
                  <div key={c.stage} className="mt-2">
                    <h3 className="text-muted-foreground text-xs font-semibold uppercase">
                      {t(`stage.${c.stage as Stage}`)} · {t("checklist.progress", { passing: c.summary.passing, total: c.summary.total })}
                    </h3>
                    <Checklist applicationId={app.id} stage={c.stage} checks={c.checks} editable={false} />
                  </div>
                ))}
              </details>
            )}
          </Panel>

          <Panel title={t("income.title")} icon={Wallet}>
            <IncomeLedger
              applicationId={app.id}
              incomeYear={app.incomeYear}
              entries={app.incomeEntries}
              assessment={income}
              documents={app.documents.filter((d) => d.isCurrent).map((d) => ({ id: d.id, title: d.title }))}
              canEdit={permissions.canWork}
            />
          </Panel>

          <Panel id="history" title={t("history.timeline")} icon={History}>
            <Timeline events={app.events} />
          </Panel>
        </div>
      </div>
      <p className="text-muted-foreground text-xs">
        {t("detail.version", { version: app.version })} · {user.name}
      </p>
    </div>
  );
}
