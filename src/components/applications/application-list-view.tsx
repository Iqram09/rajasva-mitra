import { getTranslations } from "next-intl/server";
import { FilePlus2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/common/page";
import { Link } from "@/i18n/navigation";
import { hasPermission } from "@/lib/auth/permissions";
import type { SessionUser } from "@/lib/auth/session";
import { ListQuerySchema, type ListQuery } from "@/lib/validation/schemas";
import { listApplications, listOfficers, PAGE_SIZE } from "@/services/applications";
import { ApplicationFilters } from "./filters";
import { ApplicationsTable, Pagination } from "./applications-table";

type RawParams = Record<string, string | string[] | undefined>;

/** Invalid query values are dropped individually instead of failing the whole page. */
export function parseListQuery(raw: RawParams): ListQuery {
  const flat: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    const value = Array.isArray(v) ? v[0] : v;
    if (value) flat[k] = value;
  }
  const parsed = ListQuerySchema.safeParse(flat);
  if (parsed.success) return parsed.data;
  const bad = new Set(parsed.error.issues.map((i) => String(i.path[0])));
  for (const k of bad) delete flat[k];
  return ListQuerySchema.parse(flat);
}

export async function ApplicationListView({
  user,
  searchParams,
  mode,
}: {
  user: SessionUser;
  searchParams: RawParams;
  mode: "all" | "tasks";
}) {
  const t = await getTranslations();
  const query = parseListQuery(searchParams);
  const basePath = mode === "tasks" ? "/tasks" : "/applications";
  const [result, officers] = await Promise.all([
    listApplications(user, query, { mineOnly: mode === "tasks" }),
    mode === "all" ? listOfficers() : Promise.resolve([]),
  ]);

  const makeHref = (page: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== "" && k !== "page") params.set(k, String(v));
    params.set("page", String(page));
    return `${basePath}?${params.toString()}`;
  };

  return (
    <>
      <PageHeader
        title={mode === "tasks" ? t("list.tasksTitle") : t("list.title")}
        subtitle={mode === "tasks" ? t("list.tasksSubtitle") : t("list.subtitle")}
        meta={
          <span className="text-foreground inline-flex items-center rounded-full border bg-white px-2.5 text-xs leading-6 font-medium tabular-nums">
            {t("list.count", { count: result.total })}
          </span>
        }
        actions={
          hasPermission(user.role, "application:create") && (
            <Button asChild size="lg">
              <Link href="/applications/new">
                <FilePlus2 aria-hidden />
                {t("nav.newApplication")}
              </Link>
            </Button>
          )
        }
      />
      <ApplicationFilters basePath={basePath} query={query} officers={officers} showAssignee={mode === "all"} />
      <div className="card mt-4 overflow-hidden">
        <ApplicationsTable rows={result.items} emptyText={mode === "tasks" ? t("list.emptyTasks") : t("list.empty")} />
        {result.total > 0 && (
          <Pagination page={result.page} pageCount={result.pageCount} total={result.total} pageSize={PAGE_SIZE} makeHref={makeHref} />
        )}
      </div>
    </>
  );
}
