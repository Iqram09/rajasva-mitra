import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ArrowRight, History, ListChecks, Lock, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, PageHeader } from "@/components/common/page";
import { Pagination } from "@/components/applications/applications-table";
import { describeEvent } from "@/components/workflow/event-text";
import { EVENT_ICON } from "@/components/workflow/timeline";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/auth/guards";
import { formatDate, formatDateTime } from "@/lib/format";
import { HISTORY_PAGE_SIZE, listEvents } from "@/services/history";
import { WorkflowAction } from "@/generated/prisma/enums";

export async function generateMetadata({ params }: PageProps<"/[locale]/history">): Promise<Metadata> {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: "history" }))("title") };
}

/** Restrained accent per kind of event (always with an icon and text). */
function iconTone(action: WorkflowAction) {
  if (action === "APPROVED") return "border-success-border bg-success-soft text-success";
  if (action === "REJECTED") return "border-danger-border bg-danger-soft text-danger";
  if (action === "RETURNED") return "border-warning-border bg-warning-soft text-warning-text";
  if (action === "AI_ANALYSIS_COMPLETED" || action === "AI_ANALYSIS_FAILED" || action === "AI_FEEDBACK_RECORDED")
    return "border-[#c7d7fe] bg-[#f8faff] text-[#3538cd]";
  return "bg-white text-navy";
}

export default async function HistoryPage({ params, searchParams }: PageProps<"/[locale]/history">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const t = await getTranslations();
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const page = Math.max(1, Math.min(10_000, Number(one(sp.page)) || 1));
  const actionRaw = one(sp.action);
  const action = actionRaw && (Object.values(WorkflowAction) as string[]).includes(actionRaw) ? (actionRaw as WorkflowAction) : undefined;
  const q = one(sp.q)?.trim().slice(0, 100) || undefined;
  const result = await listEvents(user, { page, action, q });

  const makeHref = (p: number) => {
    const params = new URLSearchParams();
    if (action) params.set("action", action);
    if (q) params.set("q", q);
    params.set("page", String(p));
    return `/history?${params}`;
  };

  // Group events by IST calendar day, keeping newest first.
  const days: { label: string; items: typeof result.items }[] = [];
  for (const e of result.items) {
    const label = formatDate(locale, e.createdAt);
    const last = days[days.length - 1];
    if (last && last.label === label) last.items.push(e);
    else days.push({ label, items: [e] });
  }

  return (
    <>
      <PageHeader
        title={t("history.title")}
        subtitle={
          <span className="inline-flex items-start gap-1.5">
            <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {t("history.subtitle")}
          </span>
        }
        meta={
          <span className="text-foreground inline-flex items-center rounded-full border bg-white px-2.5 text-xs leading-6 font-medium tabular-nums">
            {t("history.eventsCount", { count: result.total })}
          </span>
        }
      />
      <form method="get" role="search" className="card mb-5 flex flex-col gap-2 p-3 sm:flex-row" aria-label={t("list.filters")}>
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">{t("common.search")}</span>
          <Search className="text-subtle pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" aria-hidden />
          <Input name="q" type="search" defaultValue={q ?? ""} placeholder={t("list.searchPlaceholder")} className="pl-9" />
        </label>
        <label>
          <span className="sr-only">{t("history.filterAction")}</span>
          <select name="action" defaultValue={action ?? ""} className="select-native sm:w-72">
            <option value="">
              {t("history.filterAction")}: {t("common.all")}
            </option>
            {Object.values(WorkflowAction).map((a) => (
              <option key={a} value={a}>
                {t(`event.${a}`, { title: "…", status: "…", check: "…", result: "…", task: "…" })}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" className="h-10">
          <Search aria-hidden />
          {t("common.search")}
        </Button>
      </form>

      <div className="card overflow-hidden">
        {result.items.length === 0 ? (
          <EmptyState icon={History} text={t("history.empty")} className="py-14" />
        ) : (
          <div data-testid="history-list">
            {days.map((day) => (
              <section key={day.label} aria-label={day.label}>
                <h2 className="text-muted-foreground border-y bg-[#f9fafb] px-5 py-2 text-xs font-semibold first:border-t-0">
                  {day.label}
                </h2>
                <ol className="px-5 py-2">
                  {day.items.map((e, i) => {
                    const Icon = EVENT_ICON[e.action] ?? ListChecks;
                    const changed = e.toStatus && e.fromStatus !== e.toStatus;
                    return (
                      <li key={e.id} className="relative flex gap-3.5 py-3">
                        {i < day.items.length - 1 && <span className="bg-border absolute top-12 bottom-0 left-[15px] w-px" aria-hidden />}
                        <span
                          className={`relative flex size-8 shrink-0 items-center justify-center rounded-full border ${iconTone(e.action)}`}
                          aria-hidden
                        >
                          <Icon className="size-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                            <p className="text-foreground text-sm font-medium">{describeEvent(t, e)}</p>
                            <time className="text-muted-foreground text-xs tabular-nums" dateTime={new Date(e.createdAt).toISOString()}>
                              {formatDateTime(locale, e.createdAt)}
                            </time>
                          </div>
                          <p className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs">
                            <span className="text-foreground">{e.actor?.name ?? t("common.system")}</span>
                            {e.actorRole && <span>({t(`roles.${e.actorRole}`)})</span>}
                            <span aria-hidden>·</span>
                            <Link href={`/applications/${e.application.id}`} className="text-brand font-mono hover:underline">
                              {e.application.referenceNumber}
                            </Link>
                            <span className="truncate">{e.application.applicantName}</span>
                          </p>
                          {changed && (
                            <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                              {e.fromStatus && (
                                <span className="rounded-full border bg-[#f9fafb] px-2 leading-5 text-[#475467]">
                                  {t(`status.${e.fromStatus}`)}
                                </span>
                              )}
                              <ArrowRight className="text-subtle size-3" aria-hidden />
                              <span className="text-foreground rounded-full border border-[#b2c3da] bg-[#eef2f7] px-2 leading-5 font-medium">
                                {t(`status.${e.toStatus!}`)}
                              </span>
                            </p>
                          )}
                          {e.remarks && (
                            <p className="text-foreground mt-2 line-clamp-3 rounded-lg border-l-2 border-[#b2c3da] bg-[#f9fafb] px-3 py-1.5 text-sm whitespace-pre-line">
                              {e.remarks}
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
          </div>
        )}
        {result.total > 0 && (
          <Pagination
            page={result.page}
            pageCount={result.pageCount}
            total={result.total}
            pageSize={HISTORY_PAGE_SIZE}
            makeHref={makeHref}
          />
        )}
      </div>
    </>
  );
}
