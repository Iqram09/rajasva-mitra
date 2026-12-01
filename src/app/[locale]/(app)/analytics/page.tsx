import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Bot, CalendarRange, Clock, Layers, ShieldCheck, Target } from "lucide-react";
import { Panel, PageHeader } from "@/components/common/page";
import { SimpleBarChart, WeeklyChart } from "@/components/analytics/charts";
import { requirePermission } from "@/lib/auth/guards";
import { formatNumber, formatPercent } from "@/lib/format";
import { getAnalytics } from "@/services/analytics";

export async function generateMetadata({ params }: PageProps<"/[locale]/analytics">): Promise<Metadata> {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: "analytics" }))("title") };
}

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="bg-card rounded-lg border p-3">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-navy mt-1 text-2xl font-semibold tabular-nums">{value}</dd>
      {note && <dd className="text-muted-foreground text-xs">{note}</dd>}
    </div>
  );
}

/** Accessible table twin for each chart. */
function DataTable({ caption, headers, rows }: { caption: string; headers: string[]; rows: (string | number)[][] }) {
  return (
    <details className="mt-2 text-sm">
      <summary className="text-brand cursor-pointer text-xs">{caption}</summary>
      <table className="mt-2 w-full text-left text-xs">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h} scope="col" className="border-b py-1 pr-3 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className="border-b py-1 pr-3 tabular-nums">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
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
      <PageHeader title={t("analytics.title")} subtitle={t("analytics.subtitle")} />

      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8" data-testid="analytics-tiles">
        <Tile label={t("analytics.total")} value={formatNumber(locale, a.totals.total)} />
        <Tile label={t("analytics.active")} value={formatNumber(locale, a.totals.active)} />
        <Tile label={t("analytics.approved")} value={formatNumber(locale, a.totals.approved)} />
        <Tile label={t("analytics.rejected")} value={formatNumber(locale, a.totals.rejected)} />
        <Tile label={t("analytics.avgTime")} value={days(a.processing.avgDays)} />
        <Tile label={t("analytics.medianTime")} value={days(a.processing.medianDays)} />
        <Tile
          label={t("analytics.overdueRate")}
          value={formatPercent(locale, a.overdue.rate)}
          note={formatNumber(locale, a.overdue.count)}
        />
        <Tile label={t("analytics.returnedRate")} value={formatPercent(locale, a.returnedRate)} />
      </dl>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title={t("analytics.pendingByStage")} icon={Layers}>
          <SimpleBarChart data={pending} valueLabel={t("analytics.count")} />
          <DataTable
            caption={t("analytics.pendingByStage")}
            headers={[t("list.columns.stage"), t("analytics.count")]}
            rows={pending.map((p) => [p.label, p.value])}
          />
        </Panel>

        <Panel title={t("analytics.stageTime")} icon={Clock}>
          <p className="text-muted-foreground mb-2 text-xs">{t("analytics.stageTimeHelp")}</p>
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
          <dl className="grid grid-cols-2 gap-3">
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
          <h3 className="mt-4 text-sm font-semibold">{t("analytics.aiFeedback")}</h3>
          {a.ai.feedback.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("analytics.noData")}</p>
          ) : (
            <ul className="mt-1 space-y-1 text-sm">
              {a.ai.feedback.map((f) => (
                <li key={f.feedback} className="flex justify-between border-b py-1">
                  <span>{t(`ai.feedback.${f.feedback}`)}</span>
                  <span className="tabular-nums">{f.count}</span>
                </li>
              ))}
            </ul>
          )}
          <h3 className="mt-4 text-sm font-semibold">{t("analytics.comparison")}</h3>
          <ul className="mt-1 space-y-1 text-sm">
            <li className="flex justify-between border-b py-1">
              <span>
                {t("analytics.withAI")} ({withAI?.completed ?? 0})
              </span>
              <span>{days(withAI?.avgDays ?? null)}</span>
            </li>
            <li className="flex justify-between border-b py-1">
              <span>
                {t("analytics.withoutAI")} ({withoutAI?.completed ?? 0})
              </span>
              <span>{days(withoutAI?.avgDays ?? null)}</span>
            </li>
          </ul>
          <p className="text-muted-foreground mt-1 text-xs">{t("analytics.comparisonNote")}</p>
        </Panel>

        <Panel title={t("analytics.targetsTitle")} icon={Target}>
          <p className="text-muted-foreground mb-2 flex items-start gap-2 text-xs">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t("analytics.targetsNote")}
          </p>
          <table className="w-full text-sm">
            <tbody>
              {targetKeys.map((k) => (
                <tr key={k} className="border-b">
                  <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                    {t(`analytics.targets.${k}`)}
                  </th>
                  <td className="py-1.5 text-right font-medium">{t(`analytics.targetValues.${k}`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-sm">
            {t("analytics.traceability")}: <strong>{formatPercent(locale, a.traceability.rate)}</strong>{" "}
            <span className="text-muted-foreground text-xs">
              ({a.traceability.decisionEvents}/{a.traceability.decisions})
            </span>
          </p>
          <p className="text-sm">
            {t("analytics.completedLate")}: <strong>{formatPercent(locale, a.processing.completedLateRate)}</strong>
          </p>
        </Panel>
      </div>
    </>
  );
}
