import { useTranslations } from "next-intl";
import { ArrowDownUp, Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { LOCALITIES, type ListQuery } from "@/lib/validation/schemas";
import { ApplicationStatus } from "@/generated/prisma/enums";
import type { Role } from "@/generated/prisma/enums";

/** The four in-progress statuses, as used by the dashboard's "Pending" card. */
export const IN_PROGRESS = "RECEIVED,DOCUMENT_VERIFICATION,SECONDARY_REVIEW,FINAL_REVIEW";

type Officer = { id: string; name: string; role: Role };
type FilterKey = "q" | "status" | "priority" | "assignee" | "locality" | "from" | "to";

/**
 * Filter toolbar implemented as a plain GET form: it works without JavaScript, the URL is
 * shareable, and all filtering/sorting/pagination happens on the server.
 */
export function ApplicationFilters({
  basePath,
  query,
  officers,
  showAssignee,
}: {
  basePath: string;
  query: ListQuery;
  officers: Officer[];
  showAssignee: boolean;
}) {
  const t = useTranslations();
  const moreActive = Boolean(query.assignee || query.locality || query.from || query.to);

  const statusLabel = (v: string) =>
    v === IN_PROGRESS
      ? t("dashboard.inProgress")
      : v
          .split(",")
          .map((s) => t(`status.${s}`))
          .join(", ");
  const assigneeLabel = (v: string) =>
    v === "me" ? t("list.assignedToMe") : v === "none" ? t("common.unassigned") : (officers.find((o) => o.id === v)?.name ?? v);

  const chips: { key: FilterKey; label: string }[] = [];
  if (query.q) chips.push({ key: "q", label: `“${query.q}”` });
  if (query.status) chips.push({ key: "status", label: `${t("list.status")}: ${statusLabel(query.status)}` });
  if (query.priority) chips.push({ key: "priority", label: `${t("list.priority")}: ${t(`priority.${query.priority}`)}` });
  if (query.assignee && showAssignee) chips.push({ key: "assignee", label: `${t("list.assignee")}: ${assigneeLabel(query.assignee)}` });
  if (query.locality) chips.push({ key: "locality", label: `${t("list.locality")}: ${query.locality}` });
  if (query.from) chips.push({ key: "from", label: `${t("list.from")}: ${query.from}` });
  if (query.to) chips.push({ key: "to", label: `${t("list.to")}: ${query.to}` });

  /** Same query without one filter (and back to page 1). */
  const without = (key: FilterKey) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (k === key || k === "page" || v === undefined || v === "") continue;
      params.set(k, String(v));
    }
    const qs = params.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  // A multi-status filter that is not one of the options (e.g. from a shared link) still shows as selected.
  const customStatus = query.status?.includes(",") && query.status !== IN_PROGRESS ? query.status : null;

  return (
    <div className="space-y-3">
      <form method="get" role="search" className="card p-3" aria-label={t("list.filters")}>
        <div className="flex flex-col gap-2 xl:flex-row xl:items-center">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">{t("common.search")}</span>
            <Search className="text-subtle pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" aria-hidden />
            <Input name="q" defaultValue={query.q ?? ""} placeholder={t("list.searchPlaceholder")} className="pl-9" type="search" />
          </label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:flex xl:shrink-0">
            <label className="min-w-0">
              <span className="sr-only">{t("list.status")}</span>
              <select name="status" defaultValue={query.status ?? ""} className="select-native xl:w-44" aria-label={t("list.status")}>
                <option value="">
                  {t("list.status")}: {t("common.all")}
                </option>
                <option value={IN_PROGRESS}>{t("dashboard.inProgress")}</option>
                {customStatus && <option value={customStatus}>{statusLabel(customStatus)}</option>}
                {Object.values(ApplicationStatus).map((s) => (
                  <option key={s} value={s}>
                    {t(`status.${s}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="min-w-0">
              <span className="sr-only">{t("list.priority")}</span>
              <select name="priority" defaultValue={query.priority ?? ""} className="select-native xl:w-40" aria-label={t("list.priority")}>
                <option value="">
                  {t("list.priority")}: {t("common.all")}
                </option>
                {(["OVERDUE", "URGENT", "HIGH", "NORMAL"] as const).map((p) => (
                  <option key={p} value={p}>
                    {t(`priority.${p}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="relative min-w-0">
              <span className="sr-only">{t("list.sort")}</span>
              <select name="sort" defaultValue={query.sort} className="select-native xl:w-44" aria-label={t("list.sort")}>
                <option value="deadline">
                  {t("list.sort")}: {t("list.sortDeadline")}
                </option>
                <option value="submitted">
                  {t("list.sort")}: {t("list.sortSubmitted")}
                </option>
                <option value="reference">
                  {t("list.sort")}: {t("list.sortReference")}
                </option>
                <option value="name">
                  {t("list.sort")}: {t("list.sortName")}
                </option>
                <option value="status">
                  {t("list.sort")}: {t("list.sortStatus")}
                </option>
              </select>
            </label>
            <label className="min-w-0">
              <span className="sr-only">{t("list.sort")}</span>
              <span className="relative block">
                <ArrowDownUp className="text-subtle pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" aria-hidden />
                <select
                  name="dir"
                  defaultValue={query.dir}
                  className="select-native pl-9 xl:w-36"
                  aria-label={`${t("list.sort")} — ${t("list.ascending")} / ${t("list.descending")}`}
                >
                  <option value="asc">{t("list.ascending")}</option>
                  <option value="desc">{t("list.descending")}</option>
                </select>
              </span>
            </label>
          </div>
          <Button type="submit" className="h-10 xl:shrink-0">
            <Search aria-hidden />
            {t("common.search")}
          </Button>
        </div>

        <details className="group mt-2" open={moreActive}>
          <summary className="text-foreground inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md px-1 text-[13px] font-medium select-none hover:underline">
            <SlidersHorizontal className="text-muted-foreground size-4" aria-hidden />
            {t("list.moreFilters")}
          </summary>
          <div className="mt-2 grid grid-cols-1 gap-3 border-t pt-3 sm:grid-cols-2 lg:grid-cols-4">
            {showAssignee && (
              <label className="space-y-1.5">
                <span className="text-muted-foreground block text-xs font-medium">{t("list.assignee")}</span>
                <select name="assignee" defaultValue={query.assignee ?? ""} className="select-native">
                  <option value="">{t("common.all")}</option>
                  <option value="me">{t("list.assignedToMe")}</option>
                  <option value="none">{t("common.unassigned")}</option>
                  {officers.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} — {t(`roles.${o.role}`)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="space-y-1.5">
              <span className="text-muted-foreground block text-xs font-medium">{t("list.locality")}</span>
              <select name="locality" defaultValue={query.locality ?? ""} className="select-native">
                <option value="">{t("common.all")}</option>
                {LOCALITIES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5">
              <span className="text-muted-foreground block text-xs font-medium">{t("list.from")}</span>
              <Input type="date" name="from" defaultValue={query.from ?? ""} />
            </label>
            <label className="space-y-1.5">
              <span className="text-muted-foreground block text-xs font-medium">{t("list.to")}</span>
              <Input type="date" name="to" defaultValue={query.to ?? ""} />
            </label>
          </div>
        </details>
      </form>

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" aria-label={t("list.activeFilters")} role="group">
          <span className="text-muted-foreground text-xs font-medium">{t("list.activeFilters")}:</span>
          {chips.map((c) => (
            <Link
              key={c.key}
              href={without(c.key)}
              aria-label={t("list.removeFilter", { label: c.label })}
              className="border-info-border bg-info-soft inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full border pr-2 pl-3 text-xs font-medium text-[#1d4ed8] transition-colors hover:bg-[#dbeafe]"
            >
              <span className="truncate">{c.label}</span>
              <X className="size-3.5 shrink-0" aria-hidden />
            </Link>
          ))}
          <Link
            href={basePath}
            className="text-muted-foreground hover:text-foreground min-h-8 px-1 text-xs font-medium underline-offset-2 hover:underline"
          >
            {t("common.clearFilters")}
          </Link>
        </div>
      )}
    </div>
  );
}
