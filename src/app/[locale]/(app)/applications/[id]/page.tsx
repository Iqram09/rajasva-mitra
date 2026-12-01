import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import {
  ArrowRight,
  Bot,
  CalendarClock,
  ClipboardCheck,
  Download,
  FileText,
  Gavel,
  History,
  Info,
  RotateCcw,
  UserRound,
  Wallet,
} from "lucide-react";
import { cn } from "cn";
import { PriorityBadge, StatusBadge } from "@/components/common/badges";
import { Field, InitialsAvatar, Panel } from "@/components/common/page";
import { AIPanel, type AnalysisView, type StoredResultView } from "@/components/ai/ai-panel";
import { displayName } from "@/components/applications/app-link-row";
import { DaysRemaining } from "@/components/dashboard/dashboard-sections";
import { DocumentWorkspace } from "@/components/documents/document-workspace";
import { IncomeLedger } from "@/components/income/income-ledger";
import { ActionPanel } from "@/components/workflow/action-panel";
import { Checklist } from "@/components/workflow/checklist";
import { ReassignButton } from "@/components/workflow/reassign";
import { SectionTabs } from "@/components/workflow/section-tabs";
import { stageLabelKey } from "@/components/workflow/stage-label";
import { WorkflowStepper } from "@/components/workflow/stepper";
import { Timeline } from "@/components/workflow/timeline";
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
  const name = displayName(locale, app);
  const altName = app.applicantNameLocal && locale !== "en" ? app.applicantName : app.applicantNameLocal;
  const canAct = !app.decision && commands.some((c) => c.blockedBy === null);

  const sections = [
    { id: "actions" as const, label: t("actions.title") },
    { id: "overview" as const, label: t("detail.tabs.overview") },
    { id: "documents" as const, label: t("detail.tabs.documents") },
    { id: "verification" as const, label: t("detail.tabs.verification") },
    { id: "ai" as const, label: t("detail.tabs.ai") },
    { id: "history" as const, label: t("detail.tabs.history") },
  ];

  return (
    <div className="space-y-5">
      {/* Case header */}
      <header className="card p-5" data-testid="application-header" data-status={app.status} data-version={app.version}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3.5">
            <InitialsAvatar name={name} className="hidden size-12 text-base sm:flex" />
            <div className="min-w-0">
              <p className="text-muted-foreground font-mono text-[13px]" data-testid="reference-number">
                {app.referenceNumber}
              </p>
              <h1 className="text-foreground text-[24px] leading-tight font-semibold sm:text-[28px] [&:lang(en)]:tracking-tight">{name}</h1>
              <p className="text-muted-foreground mt-1 text-sm">
                {altName && <span>{altName} · </span>}
                {app.locality} · {t("detail.incomeYear")} {app.incomeYear}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={app.status} className="px-2.5 py-1 text-[13px]" />
            <PriorityBadge level={priority.level} className="px-2.5 py-1 text-[13px]" />
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4 border-t pt-4 lg:grid-cols-4">
          <Field label={t("list.columns.stage")}>
            <span className="font-medium">{t(stageLabelKey(app.status))}</span>
            {desk && <span className="text-muted-foreground block text-xs">{t(`roles.${desk}`)}</span>}
          </Field>
          <Field label={t("detail.deadline")}>
            <span
              className={cn("inline-flex items-center gap-1.5 font-medium tabular-nums", priority.level === "OVERDUE" && "text-danger")}
            >
              <CalendarClock className="size-4 shrink-0" aria-hidden />
              {formatDate(locale, app.deadlineAt)}
            </span>
            <DaysRemaining priority={priority} className="block" />
          </Field>
          <Field label={t("detail.assigned")}>
            {app.assignedOfficer ? (
              <>
                <span className="font-medium">{app.assignedOfficer.name}</span>
                <span className="text-muted-foreground block text-xs">{t(`roles.${app.assignedOfficer.role}`)}</span>
              </>
            ) : (
              <span className="text-muted-foreground">{t("common.unassigned")}</span>
            )}
            {permissions.canReassign && desk && officers.length > 0 && (
              <div className="mt-1.5">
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
            <details className="group">
              <summary className="text-brand inline-flex min-h-6 cursor-pointer items-center gap-1 text-sm font-medium select-none">
                <Info className="size-3.5" aria-hidden />
                {t("priority.why")}
              </summary>
              <ul className="text-muted-foreground mt-1 list-disc pl-4 text-xs" data-testid="priority-reasons">
                {priority.reasons.map((r, i) => (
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
          className="border-warning-border bg-warning-soft text-warning-text flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium"
          role="status"
        >
          <RotateCcw className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t("detail.returnedBanner", { stage: t(`status.${app.returnedFromStatus}`) })}
        </p>
      )}

      <SectionTabs label={t("detail.sections")} sections={sections} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start xl:grid-cols-[minmax(0,1fr)_440px]">
        {/* Right rail — first in DOM order so actions are reachable early on phones. */}
        <div className="space-y-5 lg:order-2">
          <Panel id="actions" title={t("actions.title")} icon={Gavel}>
            {app.decision ? (
              <div className="space-y-3 text-sm" data-testid="decision">
                <StatusBadge status={app.status} className="px-2.5 py-1 text-[13px]" />
                <p className="text-muted-foreground">
                  {t("detail.decisionBy", { name: app.decision.decidedBy.name, date: formatDateTime(locale, app.decision.decidedAt) })}
                </p>
                <p className="text-foreground rounded-lg border bg-[#f9fafb] p-3 whitespace-pre-line">{app.decision.reason}</p>
                {app.decision.certificateNumber && (
                  <div className="space-y-2 rounded-lg border p-3">
                    <p className="font-mono text-xs">{t("detail.certificate", { number: app.decision.certificateNumber })}</p>
                    <a
                      href={`/api/applications/${app.id}/certificate`}
                      className="text-foreground inline-flex min-h-10 items-center gap-2 rounded-lg border bg-white px-3 text-sm font-medium shadow-xs transition-colors hover:bg-[#f9fafb]"
                    >
                      <Download className="size-4" aria-hidden /> {t("detail.downloadCertificate")}
                    </a>
                  </div>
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

          <Panel id="ai" title={t("ai.title")} icon={Bot} bodyClassName="px-5 pb-5">
            <AIPanel
              applicationId={app.id}
              mode={mode}
              model={env().GEMINI_MODEL}
              tasks={currentStage ? aiTasks : []}
              canRequest={currentStage ? permissions.canRequestAI : false}
              canWork={currentStage ? permissions.canWork : false}
              analyses={shownAnalyses}
              incomeYear={app.incomeYear}
            />
          </Panel>
        </div>

        <div className="min-w-0 space-y-5 lg:order-1">
          <Panel id="overview" title={t("detail.applicant")} icon={UserRound}>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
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
              <Field label={t("detail.mobile")}>
                <span className="tabular-nums">{app.mobile.replace(/^(\d{2})\d{5}(\d{3})$/, "$1•••••$2")}</span>
              </Field>
              <Field label={t("detail.household")}>{app.householdSize}</Field>
              <Field label={t("detail.purpose")}>{app.purpose}</Field>
            </dl>
            <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border bg-[#f9fafb] px-3 py-2.5">
                <dt className="text-muted-foreground text-xs">{t("detail.declaredIncome")}</dt>
                <dd className="text-foreground mt-0.5 text-lg font-semibold tabular-nums">{formatINR(locale, app.declaredAnnualIncome)}</dd>
              </div>
              <div className="rounded-lg border bg-[#f9fafb] px-3 py-2.5">
                <dt className="text-muted-foreground text-xs">{t("detail.submitted")}</dt>
                <dd className="text-foreground mt-0.5 text-sm font-medium">{formatDate(locale, app.submittedAt)}</dd>
                <dd className="text-muted-foreground text-xs">
                  {t("detail.resubmissions")}: {app.resubmissionCount}
                </dd>
              </div>
              <div className="rounded-lg border bg-[#f9fafb] px-3 py-2.5">
                <dt className="text-muted-foreground text-xs">{t("detail.fee")}</dt>
                <dd className="text-foreground mt-0.5 text-sm font-medium">
                  {app.feePaid ? t("detail.feePaid", { receipt: app.feeReceiptNumber ?? "—" }) : t("detail.feeUnpaid")}
                </dd>
              </div>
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
              <details className="mt-4 rounded-lg border px-4 py-2" open={!currentStage}>
                <summary className="text-foreground min-h-9 cursor-pointer py-1.5 text-sm font-medium">
                  {t("checklist.otherStages")}
                </summary>
                {otherStages.map((c) => (
                  <div key={c.stage} className="mt-3">
                    <h3 className="text-muted-foreground text-xs font-semibold">
                      {t(`stage.${c.stage as Stage}`)} · {t("checklist.progress", { passing: c.summary.passing, total: c.summary.total })}
                    </h3>
                    <Checklist applicationId={app.id} stage={c.stage} checks={c.checks} editable={false} />
                  </div>
                ))}
              </details>
            )}
          </Panel>

          <Panel id="income" title={t("income.title")} icon={Wallet}>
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

          <p className="text-muted-foreground text-xs">
            {t("detail.version", { version: app.version })} · {user.name}
          </p>
        </div>
      </div>

      {/* Phones/tablets: sticky footer when this officer can act now. It jumps to the action panel (no duplicate controls). */}
      {canAct && (
        <div className="sticky bottom-3 z-20 mx-auto flex w-full max-w-xl items-center justify-between gap-3 rounded-xl border bg-white/95 px-4 py-2.5 shadow-(--shadow-raised) backdrop-blur-sm lg:hidden">
          <span className="flex min-w-0 items-center gap-2">
            <StatusBadge status={app.status} />
          </span>
          <a
            href="#actions"
            className="bg-primary text-primary-foreground inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-4 text-sm font-medium shadow-xs"
          >
            {t("detail.takeAction")}
            <ArrowRight className="size-4" aria-hidden />
          </a>
        </div>
      )}
    </div>
  );
}
