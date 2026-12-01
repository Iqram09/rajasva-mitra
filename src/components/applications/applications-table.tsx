import { useLocale, useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, FileSearch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PriorityBadge, StatusBadge } from "@/components/common/badges";
import { EmptyState } from "@/components/common/page";
import { Link } from "@/i18n/navigation";
import { formatDate } from "@/lib/format";
import { responsibleRole } from "@/lib/workflow/machine";
import type { ApplicationRow } from "@/services/applications";
import { displayName } from "./app-link-row";

function DeadlineText({ row }: { row: ApplicationRow }) {
  const t = useTranslations("time");
  const locale = useLocale();
  const p = row.priority;
  const active = p.level !== "CLOSED" && p.level !== "WAITING";
  return (
    <span className="flex flex-col">
      <span>{formatDate(locale, row.deadlineAt)}</span>
      {active && (
        <span className={p.level === "OVERDUE" ? "text-danger text-xs" : "text-muted-foreground text-xs"}>
          {p.daysRemaining < 0 ? t("daysOverdue", { days: -p.daysRemaining }) : t("daysLeft", { days: p.daysRemaining })}
        </span>
      )}
    </span>
  );
}

export function ApplicationsTable({ rows, emptyText }: { rows: ApplicationRow[]; emptyText: string }) {
  const t = useTranslations();
  const locale = useLocale();
  if (rows.length === 0) return <EmptyState icon={FileSearch} text={emptyText} />;

  return (
    <>
      {/* Desktop / tablet: full table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm" data-testid="applications-table">
          <thead className="bg-muted/50 text-muted-foreground border-b text-left text-xs">
            <tr>
              <th scope="col" className="px-3 py-2.5 font-medium">
                {t("list.columns.id")}
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                {t("list.columns.applicant")}
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                {t("list.columns.locality")}
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                {t("list.columns.submitted")}
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                {t("list.columns.deadline")}
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                {t("list.columns.officer")}
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                {t("list.columns.stage")}
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                {t("list.columns.status")}
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                {t("list.columns.priority")}
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                <span className="sr-only">{t("list.columns.actions")}</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => {
              const desk = responsibleRole(r.status);
              return (
                <tr key={r.id} className="hover:bg-muted/40" data-testid="application-row" data-ref={r.referenceNumber}>
                  <td className="px-3 py-2.5 font-mono text-xs whitespace-nowrap">
                    <Link href={`/applications/${r.id}`} className="text-brand hover:underline">
                      {r.referenceNumber}
                    </Link>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-medium">{displayName(locale, r)}</div>
                    {r.resubmissionCount > 0 && (
                      <div className="text-muted-foreground text-xs">{t("list.resubmitted", { count: r.resubmissionCount })}</div>
                    )}
                  </td>
                  <td className="px-3 py-2.5">{r.locality}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">{formatDate(locale, r.submittedAt)}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <DeadlineText row={r} />
                  </td>
                  <td className="px-3 py-2.5">
                    {r.assignedOfficer ? (
                      <span className="flex flex-col">
                        <span>{r.assignedOfficer.name}</span>
                      </span>
                    ) : (
                      <span className="text-muted-foreground">{t("common.unassigned")}</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-xs">{desk ? t(`roles.${desk}`) : "—"}</td>
                  <td className="px-3 py-2.5">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="px-3 py-2.5">
                    <PriorityBadge level={r.priority.level} />
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/applications/${r.id}`} aria-label={`${t("common.open")} ${r.referenceNumber}`}>
                        {t("common.open")}
                      </Link>
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile: stacked cards, no horizontal scrolling */}
      <ul className="divide-y md:hidden" data-testid="applications-cards">
        {rows.map((r) => (
          <li key={r.id}>
            <Link href={`/applications/${r.id}`} className="hover:bg-muted/40 block px-3 py-3" data-testid="application-card">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground font-mono text-xs">{r.referenceNumber}</span>
                <PriorityBadge level={r.priority.level} />
              </div>
              <div className="mt-1 font-medium">{displayName(locale, r)}</div>
              <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-2 text-xs">
                <StatusBadge status={r.status} />
                <span>{r.locality}</span>
                <span>·</span>
                <DeadlineText row={r} />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

export function Pagination({
  page,
  pageCount,
  total,
  makeHref,
}: {
  page: number;
  pageCount: number;
  total: number;
  makeHref: (p: number) => string;
}) {
  const t = useTranslations("common");
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2.5 text-sm">
      <span className="text-muted-foreground">
        {t("results", { count: total })} · {t("pageOf", { page, count: pageCount })}
      </span>
      <div className="flex gap-2">
        {page > 1 ? (
          <Button asChild variant="outline" size="lg">
            <Link href={makeHref(page - 1)} rel="prev">
              <ChevronLeft aria-hidden />
              {t("previous")}
            </Link>
          </Button>
        ) : (
          <Button variant="outline" size="lg" disabled>
            <ChevronLeft aria-hidden />
            {t("previous")}
          </Button>
        )}
        {page < pageCount ? (
          <Button asChild variant="outline" size="lg">
            <Link href={makeHref(page + 1)} rel="next">
              {t("next")}
              <ChevronRight aria-hidden />
            </Link>
          </Button>
        ) : (
          <Button variant="outline" size="lg" disabled>
            {t("next")}
            <ChevronRight aria-hidden />
          </Button>
        )}
      </div>
    </nav>
  );
}
