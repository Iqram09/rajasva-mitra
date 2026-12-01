import { useTranslations } from "next-intl";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { LOCALITIES, type ListQuery } from "@/lib/validation/schemas";
import { ApplicationStatus } from "@/generated/prisma/enums";
import type { Role } from "@/generated/prisma/enums";

const selectCls =
  "h-10 w-full rounded-md border border-input bg-white px-2.5 text-sm focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-ring";

const STATUS_OPTIONS: { value: string; key: string }[] = [
  ...Object.values(ApplicationStatus).map((s) => ({ value: s, key: `status.${s}` })),
];

/**
 * Filter bar implemented as a plain GET form: it works without JavaScript, the URL is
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
  officers: { id: string; name: string; role: Role }[];
  showAssignee: boolean;
}) {
  const t = useTranslations();
  const active = Boolean(query.q || query.status || query.priority || query.assignee || query.locality || query.from || query.to);

  return (
    <form method="get" role="search" className="bg-card rounded-lg border p-3" aria-label={t("list.filters")}>
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">{t("common.search")}</span>
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" aria-hidden />
          <Input name="q" defaultValue={query.q ?? ""} placeholder={t("list.searchPlaceholder")} className="h-10 pl-9" />
        </label>
        <Button type="submit" size="lg" className="h-10">
          <Search aria-hidden />
          {t("common.search")}
        </Button>
      </div>

      <details className="mt-2" open={active}>
        <summary className="text-navy inline-flex min-h-9 cursor-pointer items-center gap-1.5 text-sm font-medium">
          <SlidersHorizontal className="size-4" aria-hidden />
          {t("list.filters")}
        </summary>
        <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground text-xs">{t("list.status")}</span>
            <select name="status" defaultValue={query.status ?? ""} className={selectCls}>
              <option value="">{t("common.all")}</option>
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {t(o.key)}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground text-xs">{t("list.priority")}</span>
            <select name="priority" defaultValue={query.priority ?? ""} className={selectCls}>
              <option value="">{t("common.all")}</option>
              {(["OVERDUE", "URGENT", "HIGH", "NORMAL"] as const).map((p) => (
                <option key={p} value={p}>
                  {t(`priority.${p}`)}
                </option>
              ))}
            </select>
          </label>
          {showAssignee && (
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground text-xs">{t("list.assignee")}</span>
              <select name="assignee" defaultValue={query.assignee ?? ""} className={selectCls}>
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
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground text-xs">{t("list.locality")}</span>
            <select name="locality" defaultValue={query.locality ?? ""} className={selectCls}>
              <option value="">{t("common.all")}</option>
              {LOCALITIES.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground text-xs">{t("list.from")}</span>
            <Input type="date" name="from" defaultValue={query.from ?? ""} className="h-10" />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground text-xs">{t("list.to")}</span>
            <Input type="date" name="to" defaultValue={query.to ?? ""} className="h-10" />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground text-xs">{t("list.sort")}</span>
            <select name="sort" defaultValue={query.sort} className={selectCls}>
              <option value="deadline">{t("list.sortDeadline")}</option>
              <option value="submitted">{t("list.sortSubmitted")}</option>
              <option value="reference">{t("list.sortReference")}</option>
              <option value="name">{t("list.sortName")}</option>
              <option value="status">{t("list.sortStatus")}</option>
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground text-xs">&nbsp;</span>
            <select name="dir" defaultValue={query.dir} className={selectCls} aria-label={t("list.sort")}>
              <option value="asc">{t("list.ascending")}</option>
              <option value="desc">{t("list.descending")}</option>
            </select>
          </label>
        </div>
        <div className="mt-3 flex gap-2">
          <Button type="submit" variant="secondary" size="lg">
            {t("common.apply")}
          </Button>
          {active && (
            <Button asChild variant="ghost" size="lg">
              <Link href={basePath}>
                <X aria-hidden />
                {t("common.clearFilters")}
              </Link>
            </Button>
          )}
        </div>
      </details>
    </form>
  );
}
