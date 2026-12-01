import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, PageHeader } from "@/components/common/page";
import { Pagination } from "@/components/applications/applications-table";
import { describeEvent } from "@/components/workflow/event-text";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/format";
import { listEvents } from "@/services/history";
import { WorkflowAction } from "@/generated/prisma/enums";

export async function generateMetadata({ params }: PageProps<"/[locale]/history">): Promise<Metadata> {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: "history" }))("title") };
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

  return (
    <>
      <PageHeader title={t("history.title")} subtitle={t("history.subtitle")} />
      <form method="get" role="search" className="bg-card mb-4 flex flex-col gap-2 rounded-lg border p-3 sm:flex-row">
        <label className="flex-1">
          <span className="sr-only">{t("common.search")}</span>
          <Input name="q" defaultValue={q ?? ""} placeholder={t("list.searchPlaceholder")} className="h-10" />
        </label>
        <label>
          <span className="sr-only">{t("history.filterAction")}</span>
          <select
            name="action"
            defaultValue={action ?? ""}
            className="border-input h-10 w-full rounded-md border bg-white px-2.5 text-sm sm:w-64"
          >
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
        <Button type="submit" size="lg" className="h-10">
          <Search aria-hidden />
          {t("common.search")}
        </Button>
      </form>

      <div className="bg-card overflow-hidden rounded-lg border">
        {result.items.length === 0 ? (
          <EmptyState text={t("history.empty")} />
        ) : (
          <ul className="divide-y" data-testid="history-list">
            {result.items.map((e) => (
              <li key={e.id} className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[170px_150px_1fr_220px] sm:items-baseline sm:gap-3">
                <time className="text-muted-foreground text-xs tabular-nums">{formatDateTime(locale, e.createdAt)}</time>
                <Link href={`/applications/${e.application.id}`} className="text-brand font-mono text-xs hover:underline">
                  {e.application.referenceNumber}
                </Link>
                <span>
                  {describeEvent(t, e)}
                  {e.toStatus && e.fromStatus !== e.toStatus && (
                    <span className="text-muted-foreground"> → {t(`status.${e.toStatus}`)}</span>
                  )}
                  {e.remarks && <span className="text-muted-foreground line-clamp-2 block text-xs">{e.remarks}</span>}
                </span>
                <span className="text-muted-foreground text-xs">
                  {e.actor?.name ?? t("common.system")}
                  {e.actorRole && ` · ${t(`roles.${e.actorRole}`)}`}
                </span>
              </li>
            ))}
          </ul>
        )}
        {result.total > 0 && <Pagination page={result.page} pageCount={result.pageCount} total={result.total} makeHref={makeHref} />}
      </div>
    </>
  );
}
