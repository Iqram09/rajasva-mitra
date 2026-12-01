"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  AlertTriangle,
  Bot,
  ChevronDown,
  CircleSlash,
  Copy,
  FlaskConical,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { SeverityBadge } from "@/components/common/badges";
import { addIncomeEntryAction, aiFeedbackAction, requestAIAction } from "@/features/applications/actions";
import { useServerAction } from "@/hooks/use-server-action";
import { formatDateTime, formatINR } from "@/lib/format";
import type { CaseSummary, DocumentAnalysis, DraftRemarks, IncomeReview } from "@/lib/ai/schemas";
import type { IncomeAssessment } from "@/lib/income";
import type { AIFeedback, AIStatus, AITask, Stage } from "@/generated/prisma/enums";

export interface StoredResultView {
  locale: string;
  documentRefs: Record<string, { id: string; title: string; version: number; category?: string }>;
  data: unknown;
  computed?: IncomeAssessment;
}

export interface AnalysisView {
  id: string;
  task: AITask;
  stage: Stage;
  provider: string;
  model: string;
  status: AIStatus;
  errorCode: string | null;
  createdAt: Date;
  createdBy: { name: string };
  result: StoredResultView | null;
  feedback: AIFeedback | null;
}

const FEEDBACK: AIFeedback[] = ["HELPFUL", "PARTIALLY_HELPFUL", "NOT_HELPFUL", "INCORRECT"];

function List({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h4 className="text-muted-foreground text-xs font-semibold [&:lang(en)]:tracking-wide [&:lang(en)]:uppercase">{title}</h4>
      <ul className="text-foreground mt-1.5 list-disc space-y-1 pl-5 text-sm marker:text-[#98a2b3]">
        {items.map((q, i) => (
          <li key={i}>{q}</li>
        ))}
      </ul>
    </div>
  );
}

function DocumentAnalysisView({
  a,
  data,
  refs,
  canAddIncome,
  applicationId,
  incomeYear,
}: {
  a: AnalysisView;
  data: DocumentAnalysis;
  refs: StoredResultView["documentRefs"];
  canAddIncome: boolean;
  applicationId: string;
  incomeYear: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const { pending, run } = useServerAction();
  const docTitle = (ref?: string) => (ref && refs[ref] ? refs[ref].title : null);

  return (
    <div className="space-y-3">
      <p className="text-foreground text-sm">{data.overview}</p>
      <div>
        <h4 className="text-muted-foreground text-xs font-semibold [&:lang(en)]:tracking-wide [&:lang(en)]:uppercase">
          {t("ai.findings")}
        </h4>
        {data.findings.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("ai.noFindings")}</p>
        ) : (
          <ul className="mt-2 space-y-2" data-testid="ai-findings">
            {data.findings.map((f, i) => (
              <li key={i} className="rounded-lg border bg-white p-3 text-sm" data-severity={f.severity}>
                <div className="flex flex-wrap items-center gap-2">
                  <SeverityBadge severity={f.severity} />
                  <span className="text-foreground font-medium">{t(`ai.findingType.${f.type}`)}</span>
                </div>
                {docTitle(f.documentRef) && (
                  <p className="text-muted-foreground mt-1 text-xs">
                    {docTitle(f.documentRef)}
                    {f.page && ` · ${t("ai.page", { page: f.page })}`}
                  </p>
                )}
                <p className="text-foreground mt-1.5">{f.explanation}</p>
                <details className="group mt-2">
                  <summary className="text-brand inline-flex min-h-8 cursor-pointer items-center gap-1 text-xs font-medium select-none">
                    <ChevronDown className="size-3.5 transition-transform duration-150 group-open:rotate-180" aria-hidden />
                    {t("ai.showDetails")}
                  </summary>
                  <div className="mt-1.5 space-y-1.5 rounded-md bg-[#f9fafb] p-2.5 text-xs">
                    {f.evidence && (
                      <p>
                        <span className="text-muted-foreground">{t("ai.evidence")}:</span> <q className="text-foreground">{f.evidence}</q>
                      </p>
                    )}
                    <p>
                      <span className="text-foreground font-medium">{t("ai.suggested")}:</span> {f.suggestedVerification}
                    </p>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </div>
      {data.documents.length > 0 && (
        <details>
          <summary className="text-foreground inline-flex min-h-8 cursor-pointer items-center text-[13px] font-medium">
            {t("ai.extracted")}
          </summary>
          <ul className="mt-2 space-y-2">
            {data.documents.map((d) => (
              <li key={d.documentRef} className="rounded-lg border bg-white p-3 text-xs">
                <p className="text-sm font-medium">
                  {docTitle(d.documentRef) ?? d.documentRef}{" "}
                  <span className="text-muted-foreground font-normal">· {t(`ai.readability.${d.readability}`)}</span>
                </p>
                <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
                  <dt className="text-muted-foreground">{t("ai.field.type")}</dt>
                  <dd>{d.detectedType}</dd>
                  {d.applicantName && (
                    <>
                      <dt className="text-muted-foreground">{t("ai.field.name")}</dt>
                      <dd>{d.applicantName}</dd>
                    </>
                  )}
                  {d.address && (
                    <>
                      <dt className="text-muted-foreground">{t("ai.field.address")}</dt>
                      <dd>{d.address}</dd>
                    </>
                  )}
                  {d.incomeAmountRupees !== undefined && (
                    <>
                      <dt className="text-muted-foreground">{t("ai.field.income")}</dt>
                      <dd>
                        {formatINR(locale, Math.round(d.incomeAmountRupees * 100))}
                        {d.incomePeriod && ` · ${t(`incomePeriod.${d.incomePeriod}`)}`}
                      </dd>
                    </>
                  )}
                  {d.incomeSource && (
                    <>
                      <dt className="text-muted-foreground">{t("ai.field.source")}</dt>
                      <dd>{t(`incomeSource.${d.incomeSource}`)}</dd>
                    </>
                  )}
                  {d.financialYear && (
                    <>
                      <dt className="text-muted-foreground">{t("ai.field.year")}</dt>
                      <dd>{d.financialYear}</dd>
                    </>
                  )}
                  {d.issuer && (
                    <>
                      <dt className="text-muted-foreground">{t("ai.field.issuer")}</dt>
                      <dd>{d.issuer}</dd>
                    </>
                  )}
                  {d.relevantDates?.length ? (
                    <>
                      <dt className="text-muted-foreground">{t("ai.field.dates")}</dt>
                      <dd>{d.relevantDates.join(", ")}</dd>
                    </>
                  ) : null}
                  {d.missingInformation?.length ? (
                    <>
                      <dt className="text-muted-foreground">{t("ai.field.missing")}</dt>
                      <dd>{d.missingInformation.join("; ")}</dd>
                    </>
                  ) : null}
                  {d.unreadableSections?.length ? (
                    <>
                      <dt className="text-muted-foreground">{t("ai.field.unreadable")}</dt>
                      <dd>{d.unreadableSections.join("; ")}</dd>
                    </>
                  ) : null}
                </dl>
                {/* Only income EVIDENCE can enter the ledger; a self-declaration is the claim being verified. */}
                {canAddIncome &&
                  d.incomeAmountRupees !== undefined &&
                  d.incomeAmountRupees > 0 &&
                  refs[d.documentRef]?.category === "INCOME_PROOF" && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-2"
                      disabled={pending}
                      data-testid="add-to-ledger"
                      onClick={() =>
                        run(
                          () =>
                            addIncomeEntryAction({
                              applicationId,
                              source: d.incomeSource ?? "OTHER",
                              description: `${d.applicantName ?? ""} — ${d.issuer ?? d.detectedType}`.replace(/^ — /, "").slice(0, 200),
                              period: d.incomePeriod ?? "ANNUAL",
                              amountRupees: d.incomeAmountRupees!,
                              financialYear: d.financialYear && /^\d{4}-\d{2}$/.test(d.financialYear) ? d.financialYear : incomeYear,
                              documentId: refs[d.documentRef]!.id,
                              aiAnalysisId: a.id,
                            }),
                          { success: t("income.addedFromAI") },
                        )
                      }
                    >
                      <Plus aria-hidden /> {t("income.addFromAI")}
                    </Button>
                  )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function ComputedBlock({ c }: { c: IncomeAssessment }) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <div className="rounded-lg border bg-white p-3 text-sm">
      <h4 className="text-foreground text-xs font-semibold">{t("ai.computedTitle")}</h4>
      <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        <dt className="text-muted-foreground">{t("income.declared")}</dt>
        <dd className="tabular-nums">{formatINR(locale, c.declaredAnnual)}</dd>
        <dt className="text-muted-foreground">{t("income.supported")}</dt>
        <dd className="tabular-nums">{formatINR(locale, c.supportedAnnual)}</dd>
        <dt className="text-muted-foreground">{t("income.difference")}</dt>
        <dd className="tabular-nums">
          {c.difference >= 0 ? "+" : "−"}
          {formatINR(locale, Math.abs(c.difference))}
        </dd>
      </dl>
      <p className="mt-1 font-medium">{t(`income.status.${c.status}`)}</p>
    </div>
  );
}

function IncomeReviewView({ data, computed }: { data: IncomeReview; computed?: IncomeAssessment }) {
  const t = useTranslations();
  return (
    <div className="space-y-3">
      {computed && <ComputedBlock c={computed} />}
      <div>
        <h4 className="text-muted-foreground text-xs font-semibold [&:lang(en)]:tracking-wide [&:lang(en)]:uppercase">
          {t("ai.explanation")}
        </h4>
        <p className="mt-1 text-sm">{data.explanation}</p>
      </div>
      {data.observations.length > 0 && (
        <div>
          <h4 className="text-muted-foreground text-xs font-semibold [&:lang(en)]:tracking-wide [&:lang(en)]:uppercase">
            {t("ai.observations")}
          </h4>
          <ul className="mt-1 space-y-1.5">
            {data.observations.map((o, i) => (
              <li key={i} className="flex flex-wrap items-start gap-2 text-sm">
                <SeverityBadge severity={o.severity} />
                <span className="min-w-0 flex-1">
                  {o.explanation}
                  {o.evidence && <span className="text-muted-foreground text-xs"> — {o.evidence}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <List title={t("ai.questions")} items={data.clarificationQuestions} />
      <List title={t("ai.verifySteps")} items={data.suggestedVerification} />
    </div>
  );
}

function CaseSummaryView({
  data,
  refs,
  computed,
}: {
  data: CaseSummary;
  refs: StoredResultView["documentRefs"];
  computed?: IncomeAssessment;
}) {
  const t = useTranslations();
  return (
    <div className="space-y-3">
      <p className="text-sm whitespace-pre-line">{data.summary}</p>
      {computed && <ComputedBlock c={computed} />}
      <List title={t("ai.completedChecks")} items={data.completedChecks} />
      {data.outstandingIssues.length > 0 && (
        <div>
          <h4 className="text-muted-foreground text-xs font-semibold [&:lang(en)]:tracking-wide [&:lang(en)]:uppercase">
            {t("ai.outstanding")}
          </h4>
          <ul className="mt-1 space-y-1.5">
            {data.outstandingIssues.map((o, i) => (
              <li key={i} className="flex items-start gap-2 text-sm">
                <SeverityBadge severity={o.severity} />
                <span>{o.issue}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <List
        title={t("ai.keyEvidence")}
        items={data.keyEvidence.map((k) =>
          k.documentRef && refs[k.documentRef] ? `${refs[k.documentRef]!.title}: ${k.description}` : k.description,
        )}
      />
      <List title={t("ai.questions")} items={data.clarificationQuestions} />
    </div>
  );
}

function DraftView({ data }: { data: DraftRemarks }) {
  const t = useTranslations();
  const [text, setText] = useState(data.remarks);
  return (
    <div className="space-y-2">
      <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} aria-label={t("ai.draftResult")} className="text-sm" />
      <p className="text-muted-foreground text-xs">{t("ai.editDraftHint")}</p>
      <Button
        size="sm"
        variant="outline"
        onClick={async () => {
          await navigator.clipboard.writeText(text);
          toast.success(t("ai.copied"));
        }}
      >
        <Copy aria-hidden /> {t("ai.copy")}
      </Button>
    </div>
  );
}

function FeedbackBar({ a, applicationId }: { a: AnalysisView; applicationId: string }) {
  const t = useTranslations();
  const { pending, run } = useServerAction();
  return (
    <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-[#dbe4ff] pt-3">
      <span className="text-muted-foreground text-xs">{t("ai.feedbackQuestion")}</span>
      {FEEDBACK.map((f) => (
        <button
          key={f}
          type="button"
          disabled={pending}
          aria-pressed={a.feedback === f}
          onClick={() => run(() => aiFeedbackAction({ analysisId: a.id, feedback: f, applicationId }), { success: t("ai.feedbackThanks") })}
          className={cn(
            "min-h-8 rounded-full border px-2.5 text-xs font-medium transition-colors duration-150",
            a.feedback === f ? "border-navy bg-navy text-white" : "bg-white text-[#344054] hover:border-[#98a2b3]",
          )}
        >
          {t(`ai.feedback.${f}`)}
        </button>
      ))}
    </div>
  );
}

export function AnalysisResult({
  a,
  applicationId,
  canWork,
  incomeYear,
}: {
  a: AnalysisView;
  applicationId: string;
  canWork: boolean;
  incomeYear: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const demo = a.provider === "demo";
  return (
    <div className="rounded-xl border border-[#dbe4ff] bg-[#f8faff] p-4" data-testid={`ai-result-${a.task}`} data-provider={a.provider}>
      <div className="text-muted-foreground mb-3 flex flex-wrap items-center gap-2 text-xs">
        {demo ? (
          <span className="border-warning-border bg-warning-soft text-warning-text inline-flex items-center gap-1 rounded-full border px-2 leading-5 font-medium">
            <FlaskConical className="size-3" aria-hidden /> {t("ai.modeDemo")}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#c7d7fe] bg-white px-2 leading-5 font-medium text-[#3538cd]">
            <Sparkles className="size-3" aria-hidden /> {t("ai.generatedTag")} · {a.model}
          </span>
        )}
        <span>
          {formatDateTime(locale, a.createdAt)} · {a.createdBy.name}
        </span>
      </div>
      {a.status === "FAILED" || !a.result ? (
        <p
          className="border-warning-border bg-warning-soft text-warning-text flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm"
          role="status"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t("ai.failed", { code: a.errorCode ?? "UNAVAILABLE" })}
        </p>
      ) : (
        <>
          {a.task === "DOCUMENT_ANALYSIS" && (
            <DocumentAnalysisView
              a={a}
              data={a.result.data as DocumentAnalysis}
              refs={a.result.documentRefs}
              canAddIncome={canWork}
              applicationId={applicationId}
              incomeYear={incomeYear}
            />
          )}
          {a.task === "INCOME_REVIEW" && <IncomeReviewView data={a.result.data as IncomeReview} computed={a.result.computed} />}
          {a.task === "CASE_SUMMARY" && (
            <CaseSummaryView data={a.result.data as CaseSummary} refs={a.result.documentRefs} computed={a.result.computed} />
          )}
          {a.task === "DRAFT_REMARKS" && <DraftView data={a.result.data as DraftRemarks} />}
          {canWork && <FeedbackBar a={a} applicationId={applicationId} />}
        </>
      )}
    </div>
  );
}

export function AIPanel({
  applicationId,
  mode,
  model,
  tasks,
  canRequest,
  canWork,
  analyses,
  incomeYear,
}: {
  applicationId: string;
  mode: "live" | "demo" | "disabled";
  model: string;
  tasks: AITask[];
  canRequest: boolean;
  canWork: boolean;
  analyses: AnalysisView[];
  incomeYear: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const { pending, run } = useServerAction();
  const [runningTask, setRunningTask] = useState<AITask | null>(null);
  const [lastCached, setLastCached] = useState<string | null>(null);

  const latest = (task: AITask) => analyses.find((a) => a.task === task);
  const shownIds = new Set(tasks.map((task) => latest(task)?.id).filter(Boolean));
  const earlier = analyses.filter((a) => !shownIds.has(a.id));

  return (
    <div className="space-y-4" data-testid="ai-panel">
      <div className="flex flex-wrap items-center gap-2">
        {mode === "live" && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#c7d7fe] bg-[#f8faff] px-2.5 text-xs leading-6 font-medium text-[#3538cd]">
            <span className="size-1.5 rounded-full bg-[#3538cd]" aria-hidden />
            {t("ai.modeLive", { model })}
          </span>
        )}
        {mode === "disabled" && (
          <span className="text-muted-foreground inline-flex items-center gap-1.5 rounded-full border bg-[#f9fafb] px-2.5 text-xs leading-6 font-medium">
            <CircleSlash className="size-3.5" aria-hidden />
            {t("ai.modeDisabled")}
          </span>
        )}
      </div>
      {/* The human-decision rule stays visible at all times. */}
      <p className="text-foreground flex items-start gap-2 rounded-lg border bg-[#f9fafb] px-3 py-2.5 text-xs" role="note">
        <ShieldCheck className="text-success mt-0.5 size-4 shrink-0" aria-hidden />
        {t("app.aiDisclaimer")}
      </p>
      {mode === "demo" && (
        <p
          className="border-warning-border bg-warning-soft text-warning-text flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs"
          data-testid="ai-demo-notice"
        >
          <FlaskConical className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            <strong>{t("ai.modeDemo")}.</strong> {t("ai.demoNotice")}
          </span>
        </p>
      )}
      {!canRequest && mode !== "disabled" && (
        <p className="text-muted-foreground rounded-lg border bg-[#f9fafb] px-3 py-2.5 text-xs">{t("ai.readOnly")}</p>
      )}

      {tasks.map((task) => {
        const last = latest(task);
        const busy = pending && runningTask === task;
        return (
          <section
            key={task}
            className="space-y-3 border-t pt-4 first-of-type:border-t-0 first-of-type:pt-0"
            aria-labelledby={`ai-${task}`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <h3 id={`ai-${task}`} className="text-foreground flex items-center gap-1.5 text-sm font-semibold">
                  <Sparkles className="size-4 text-[#3538cd]" aria-hidden /> {t(`ai.task.${task}`)}
                </h3>
                <p className="text-muted-foreground mt-0.5 text-xs">{t(`ai.taskHelp.${task}`)}</p>
              </div>
              {canRequest && mode !== "disabled" && (
                <Button
                  size="sm"
                  variant={last ? "outline" : "default"}
                  disabled={pending}
                  data-testid={`run-${task}`}
                  onClick={() => {
                    setRunningTask(task);
                    setLastCached(null);
                    // Unchanged evidence returns the cached result (no duplicate provider call).
                    run(() => requestAIAction({ applicationId, task }), {
                      onSuccess: (d) => {
                        if (d.cached) setLastCached(task);
                        if (d.status === "FAILED") toast.warning(t("ai.unavailable"));
                      },
                    });
                  }}
                >
                  {busy ? <Loader2 className="animate-spin" aria-hidden /> : last ? <RefreshCw aria-hidden /> : <Sparkles aria-hidden />}
                  {busy ? t("ai.running") : last ? t("ai.rerun") : t("ai.run")}
                </Button>
              )}
            </div>
            {busy && (
              <div className="space-y-2 rounded-xl border border-[#dbe4ff] bg-[#f8faff] p-4" aria-live="polite">
                <div className="h-3 w-3/4 animate-pulse rounded bg-[#e0e7ff]" />
                <div className="h-3 w-full animate-pulse rounded bg-[#e0e7ff]" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-[#e0e7ff]" />
                <span className="sr-only">{t("ai.running")}</span>
              </div>
            )}
            {lastCached === task && last && (
              <p className="text-muted-foreground text-xs">{t("ai.cached", { date: formatDateTime(locale, last.createdAt) })}</p>
            )}
            {last ? (
              <AnalysisResult a={last} applicationId={applicationId} canWork={canWork} incomeYear={incomeYear} />
            ) : (
              !busy && (
                <p className="text-muted-foreground rounded-lg border border-dashed px-3 py-2.5 text-xs">
                  <Bot className="mr-1 inline size-3.5 align-[-2px]" aria-hidden />
                  {t("ai.noResultYet")}
                </p>
              )
            )}
          </section>
        );
      })}

      {earlier.length > 0 && (
        <details className="rounded-lg border px-4 py-2">
          <summary className="text-foreground min-h-9 cursor-pointer py-1.5 text-sm font-medium">
            {t("ai.history")} ({earlier.length})
          </summary>
          <ul className="mt-2 space-y-2">
            {earlier.map((a) => (
              <li key={a.id}>
                <details>
                  <summary className="cursor-pointer text-sm">
                    {t(`ai.task.${a.task}`)} · {t(`stage.${a.stage}`)} · {formatDateTime(locale, a.createdAt)}
                    {a.status === "FAILED" && ` · ${a.errorCode}`}
                  </summary>
                  <div className="mt-2">
                    <AnalysisResult a={a} applicationId={applicationId} canWork={false} incomeYear={incomeYear} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
