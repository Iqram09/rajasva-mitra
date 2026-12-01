import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Bot, CalendarRange, Clock, Database, Gauge, Layers, ShieldCheck, Target, Timer, Inbox } from "lucide-react";
import { cn } from "cn";
import { Panel, PageHeader, SectionLabel } from "@/components/common/page";
import { SimpleBarChart, WeeklyChart } from "@/components/analytics/charts";
import { requirePermission } from "@/lib/auth/guards";
import { formatDateTime, formatNumber, formatPercent } from "@/lib/format";
import { getAnalytics } from "@/services/analytics";

export async function generateMetadata({ params }: PageProps<"/[locale]/analytics">): Promise<Metadata> {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: "analytics" }))("title") };
}

function Tile({ label, value, note, className }: { label: string; value: string; note?: string; className?: string }) {
  return (
    <div className={cn("min-w-0 rounded-lg border bg-[#fcfcfd] px-3.5 py-3", className)}>
      <dt className="text-muted-foreground text-xs leading-snug">{label}</dt>
      <dd className="text-foreground mt-1 text-[26px] leading-tight font-semibold tabular-nums">{value}</dd>
      {note && <dd className="text-muted-foreground text-xs tabular-nums">{note}</dd>}
    </div>
  );
}

function KpiGroup({ title, icon: Icon, children }: { title: string; icon: typeof Clock; children: React.ReactNode }) {
  return (
    <section className="card p-4">
      <SectionLabel className="mb-3 flex items-center gap-1.5">
        <Icon className="size-3.5" aria-hidden />
        {title}
      </SectionLabel>
      <dl className="grid grid-cols-2 gap-2.5">{children}</dl>
    </section>
  );
}

/** Accessible table twin for each chart. */
function DataTable({ caption, headers, rows }: { caption: string; headers: string[]; rows: (string | number)[][] }) {
  return (
    <details className="mt-3 text-sm">
      <summary className="text-brand inline-flex min-h-8 cursor-pointer items-center text-xs font-medium">{caption}</summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {headers.map((h) => (
                <th key={h} scope="col" className="text-muted-foreground border-b py-1.5 pr-3 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j} className="border-b py-1.5 pr-3 tabular-nums">
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export default async function AnalyticsPage({ params }: PageProps<"/[locale]/analytics">) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requirePermission("analytics:view");
  const t = await getTranslations();
  const a = await getAnalytics();
  const days = (v: number | null) => (v === null ? "—" : t("time.daysDecimal", { value: formatNumber(locale, v, 1) }));

  const pending = a.pendingByStage.map((p) => ({ label: t(`status.${p.status}`), value: p.count }));
  const stageTime = a.stageDurations.map((s) => ({ label: t(`status.${s.status}`), value: Number((s.avgDays ?? 0).toFixed(2)) }));
  const withAI = a.ai.comparison.find((c) => c.aiUsed);
  const withoutAI = a.ai.comparison.find((c) => !c.aiUsed);
  const targetKeys = ["docReview", "overall", "overdue", "dataEntry", "traceability", "unauthorized"] as const;

  return (
    <>
      <PageHeader
        title={t("analytics.title")}
        subtitle={t("analytics.subtitle")}
        meta={
          <span className="text-foreground inline-flex items-center gap-1.5 rounded-full border bg-white px-2.5 text-xs leading-6 font-medium">
            <Database className="text-muted-foreground size-3.5" aria-hidden />
            {t("analytics.asOf", { date: formatDateTime(locale, new Date()) })}
          </span>
        }
      />

      {/* Actual figures from the demo database, grouped by what they answer. */}
      <div className="grid gap-4 lg:grid-cols-3" data-testid="analytics-tiles">
        <KpiGroup title={t("analytics.groups.volume")} icon={Inbox}>
          <Tile label={t("analytics.total")} value={formatNumber(locale, a.totals.total)} />
          <Tile label={t("analytics.active")} value={formatNumber(locale, a.totals.active)} />
          <Tile label={t("analytics.approved")} value={formatNumber(locale, a.totals.approved)} />
          <Tile label={t("analytics.rejected")} value={formatNumber(locale, a.totals.rejected)} />
        </KpiGroup>
        <KpiGroup title={t("analytics.groups.time")} icon={Timer}>
          <Tile label={t("analytics.avgTime")} value={days(a.processing.avgDays)} />
          <Tile label={t("analytics.medianTime")} value={days(a.processing.medianDays)} />
          <Tile label={t("analytics.completedLate")} value={formatPercent(locale, a.processing.completedLateRate)} className="col-span-2" />
        </KpiGroup>
        <KpiGroup title={t("analytics.groups.quality")} icon={Gauge}>
          <Tile
            label={t("analytics.overdueRate")}
            value={formatPercent(locale, a.overdue.rate)}
            note={formatNumber(locale, a.overdue.count)}
          />
          <Tile label={t("analytics.returnedRate")} value={formatPercent(locale, a.returnedRate)} />
          <Tile
            label={t("analytics.traceability")}
            value={formatPercent(locale, a.traceability.rate)}
            note={`${a.traceability.decisionEvents}/${a.traceability.decisions}`}
            className="col-span-2"
          />
        </KpiGroup>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title={t("analytics.pendingByStage")} icon={Layers}>
          <SimpleBarChart data={pending} valueLabel={t("analytics.count")} />
          <DataTable
            caption={t("analytics.pendingByStage")}
            headers={[t("list.columns.stage"), t("analytics.count")]}
            rows={pending.map((p) => [p.label, p.value])}
          />
        </Panel>

        <Panel title={t("analytics.stageTime")} description={t("analytics.stageTimeHelp")} icon={Clock}>
          {stageTime.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("analytics.noData")}</p>
          ) : (
            <SimpleBarChart data={stageTime} valueLabel={t("analytics.days")} decimals={1} />
          )}
          <DataTable
            caption={t("analytics.stageTime")}
            headers={[t("list.columns.stage"), t("analytics.days"), t("analytics.medianTime")]}
            rows={a.stageDurations.map((s) => [
              t(`status.${s.status}`),
              formatNumber(locale, s.avgDays ?? 0, 1),
              formatNumber(locale, s.medianDays ?? 0, 1),
            ])}
          />
        </Panel>

        <Panel title={t("analytics.weekly")} icon={CalendarRange} className="lg:col-span-2">
          <WeeklyChart data={a.weekly} receivedLabel={t("analytics.received")} decidedLabel={t("analytics.decided")} />
          <DataTable
            caption={t("analytics.weekly")}
            headers={[t("history.when"), t("analytics.received"), t("analytics.decided")]}
            rows={a.weekly.map((w) => [w.week, w.received, w.completed])}
          />
        </Panel>

        <Panel title={t("analytics.aiTitle")} icon={Bot}>
          <dl className="grid grid-cols-2 gap-2.5">
            <Tile label={t("analytics.aiUsage")} value={formatPercent(locale, a.ai.usageRate)} />
            <Tile label={t("analytics.aiRuns")} value={formatNumber(locale, a.ai.succeeded)} />
            <Tile
              label={t("analytics.aiFailures")}
              value={formatNumber(locale, a.ai.failed)}
              note={`${t("analytics.aiFailureRate")}: ${formatPercent(locale, a.ai.failureRate)}`}
            />
            <Tile
              label={t("analytics.aiEntries")}
              value={formatPercent(locale, a.ai.incomeEntryOrigins.aiShare)}
              note={`${a.ai.incomeEntryOrigins.aiSuggested} / ${a.ai.incomeEntryOrigins.aiSuggested + a.ai.incomeEntryOrigins.officerEntered}`}
            />
          </dl>
          <h3 className="text-foreground mt-5 text-sm font-semibold">{t("analytics.aiFeedback")}</h3>
          {a.ai.feedback.length === 0 ? (
            <p className="text-muted-foreground mt-1 text-sm">{t("analytics.noData")}</p>
          ) : (
            <ul className="mt-2 divide-y rounded-lg border text-sm">
              {a.ai.feedback.map((f) => (
                <li key={f.feedback} className="flex justify-between px-3 py-2">
                  <span>{t(`ai.feedback.${f.feedback}`)}</span>
                  <span className="font-medium tabular-nums">{f.count}</span>
                </li>
              ))}
            </ul>
          )}
          <h3 className="text-foreground mt-5 text-sm font-semibold">{t("analytics.comparison")}</h3>
          <ul className="mt-2 divide-y rounded-lg border text-sm">
            <li className="flex justify-between px-3 py-2">
              <span>
                {t("analytics.withAI")} ({withAI?.completed ?? 0})
              </span>
              <span className="font-medium tabular-nums">{days(withAI?.avgDays ?? null)}</span>
            </li>
            <li className="flex justify-between px-3 py-2">
              <span>
                {t("analytics.withoutAI")} ({withoutAI?.completed ?? 0})
              </span>
              <span className="font-medium tabular-nums">{days(withoutAI?.avgDays ?? null)}</span>
            </li>
          </ul>
          <p className="text-muted-foreground mt-2 text-xs">{t("analytics.comparisonNote")}</p>
        </Panel>

        {/* Proposed targets are visually distinct from the actual figures above: dashed outline + "Proposed" label. */}
        <section aria-labelledby="targets-title" className="rounded-xl border-2 border-dashed border-[#d0d5dd] bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 id="targets-title" className="text-foreground flex items-center gap-2 text-base font-semibold">
              <span className="bg-muted text-navy flex size-7 items-center justify-center rounded-lg" aria-hidden>
                <Target className="size-4" />
              </span>
              {t("analytics.targetsTitle")}
            </h2>
            <span className="border-info-border bg-info-soft rounded-full border px-2 text-xs leading-5 font-medium text-[#1d4ed8]">
              {t("analytics.proposed")}
            </span>
          </div>
          <p className="text-muted-foreground mt-2 flex items-start gap-2 text-xs">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t("analytics.targetsNote")}
          </p>
          <table className="mt-4 w-full text-sm">
            <tbody className="divide-y">
              {targetKeys.map((k) => (
                <tr key={k}>
                  <th scope="row" className="text-foreground py-2.5 pr-3 text-left font-normal">
                    {t(`analytics.targets.${k}`)}
                  </th>
                  <td className="text-foreground py-2.5 text-right font-medium">{t(`analytics.targetValues.${k}`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </>
  );
}
