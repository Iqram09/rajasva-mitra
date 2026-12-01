import { useLocale, useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, FileSearch, MapPin } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { PriorityBadge, StatusBadge } from "@/components/common/badges";
import { EmptyState, InitialsAvatar } from "@/components/common/page";
import { DaysRemaining } from "@/components/dashboard/dashboard-sections";
import { Link } from "@/i18n/navigation";
import { formatDate } from "@/lib/format";
import { responsibleRole } from "@/lib/workflow/machine";
import type { ApplicationRow } from "@/services/applications";
import { displayName } from "./app-link-row";

/** Thin left edge on overdue / urgent rows — a second cue next to the priority badge. */
function edge(level: ApplicationRow["priority"]["level"]) {
  return level === "OVERDUE" ? "shadow-[inset_3px_0_0_var(--danger)]" : level === "URGENT" ? "shadow-[inset_3px_0_0_var(--warning)]" : "";
}

const TH = "px-3 py-3 text-left text-xs font-medium text-muted-foreground whitespace-nowrap first:pl-4 last:pr-4";

const STEP: Partial<Record<ApplicationRow["status"], number>> = {
  RECEIVED: 1,
  DOCUMENT_VERIFICATION: 2,
  SECONDARY_REVIEW: 3,
  FINAL_REVIEW: 4,
  APPROVED: 4,
  REJECTED: 4,
};

/** Four-segment progress through the officer stages (the status badge names the stage). */
function StageProgress({ status }: { status: ApplicationRow["status"] }) {
  const t = useTranslations();
  const step = STEP[status];
  const returned = status === "RETURNED";
  const closed = status === "APPROVED" || status === "REJECTED";
  return (
    <div>
      <div className="flex gap-0.5" aria-hidden>
        {[1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className={cn(
              "h-1.5 w-5 rounded-full",
              returned
                ? "bg-warning/60"
                : step && i < step
                  ? "bg-success"
                  : step && i === step
                    ? closed
                      ? "bg-success"
                      : "bg-brand"
                    : "bg-[#e4e7ec]",
            )}
          />
        ))}
      </div>
      <div className="text-muted-foreground mt-1 text-xs whitespace-nowrap">
        {step ? t("list.stepOf", { step, total: 4 }) : t("stepper.returned")}
      </div>
    </div>
  );
}

export function ApplicationsTable({
  rows,
  emptyText,
  emptyAction,
}: {
  rows: ApplicationRow[];
  emptyText: string;
  emptyAction?: React.ReactNode;
}) {
  const t = useTranslations();
  const locale = useLocale();
  if (rows.length === 0) return <EmptyState icon={FileSearch} text={emptyText} action={emptyAction} className="py-14" />;

  return (
    <>
      {/* ≥1280px: full table (fits beside the sidebar without horizontal scrolling) */}
      <div className="hidden overflow-x-auto xl:block">
        <table className="w-full text-sm" data-testid="applications-table">
          <thead className="border-b bg-[#f9fafb]">
            <tr>
              <th scope="col" className={TH}>
                {t("list.columns.id")}
              </th>
              <th scope="col" className={TH}>
                {t("list.columns.applicant")}
              </th>
              <th scope="col" className={TH}>
                {t("list.columns.stage")}
              </th>
              <th scope="col" className={TH}>
                {t("list.columns.priority")}
              </th>
              <th scope="col" className={TH}>
                {t("list.columns.deadline")}
              </th>
              <th scope="col" className={cn(TH, "hidden xl:table-cell")}>
                {t("list.columns.officer")}
              </th>
              <th scope="col" className={TH}>
                {t("list.columns.status")}
              </th>
              <th scope="col" className={TH}>
                <span className="sr-only">{t("list.columns.actions")}</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => {
              const desk = responsibleRole(r.status);
              const name = displayName(locale, r);
              return (
                <tr
                  key={r.id}
                  className="group transition-colors duration-150 hover:bg-[#f9fafb]"
                  data-testid="application-row"
                  data-ref={r.referenceNumber}
                >
                  <td className={cn("py-3 pr-3 pl-4 align-top whitespace-nowrap", edge(r.priority.level))}>
                    <Link href={`/applications/${r.id}`} className="text-brand font-mono text-[13px] font-medium hover:underline">
                      {r.referenceNumber}
                    </Link>
                    <div className="text-muted-foreground mt-0.5 text-xs">{formatDate(locale, r.submittedAt)}</div>
                  </td>
                  <td className="px-3 py-3 align-top">
                    <div className="flex min-w-[170px] items-start gap-2.5">
                      <InitialsAvatar name={name} className="hidden 2xl:flex" />
                      <div className="min-w-0">
                        <div className="text-foreground font-medium">{name}</div>
                        <div className="text-muted-foreground flex flex-wrap items-center gap-x-1.5 text-xs">
                          <span>{r.locality}</span>
                          {r.resubmissionCount > 0 && (
                            <>
                              <span aria-hidden>·</span>
                              <span>{t("list.resubmitted", { count: r.resubmissionCount })}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 align-top">
                    <StageProgress status={r.status} />
                    {desk && <div className="text-foreground mt-0.5 text-xs whitespace-nowrap">{t(`roles.${desk}`)}</div>}
                  </td>
                  <td className="px-3 py-3 align-top">
                    <PriorityBadge level={r.priority.level} />
                  </td>
                  <td className="px-3 py-3 align-top whitespace-nowrap">
                    <div className={cn("text-foreground tabular-nums", r.priority.level === "OVERDUE" && "text-danger font-medium")}>
                      {formatDate(locale, r.deadlineAt)}
                    </div>
                    <DaysRemaining priority={r.priority} />
                  </td>
                  <td className="hidden px-3 py-3 align-top xl:table-cell">
                    {r.assignedOfficer ? (
                      <span className="text-foreground">{r.assignedOfficer.name}</span>
                    ) : (
                      <span className="text-muted-foreground">{t("common.unassigned")}</span>
                    )}
                  </td>
                  <td className="px-3 py-3 align-top">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="py-3 pr-4 pl-2 text-right align-top">
                    <Button asChild variant="outline" size="icon-sm" className="group-hover:border-[#98a2b3]">
                      <Link href={`/applications/${r.id}`} aria-label={`${t("common.open")} ${r.referenceNumber}`} title={t("common.open")}>
                        <ChevronRight aria-hidden />
                      </Link>
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* <1280px: stacked cards, no horizontal scrolling */}
      <ul className="divide-y xl:hidden" data-testid="applications-cards">
        {rows.map((r) => {
          const name = displayName(locale, r);
          return (
            <li key={r.id}>
              <Link
                href={`/applications/${r.id}`}
                className={cn("block px-4 py-4 transition-colors duration-150 active:bg-[#f2f4f7]", edge(r.priority.level))}
                data-testid="application-card"
              >
                <div className="flex items-start gap-3">
                  <InitialsAvatar name={name} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-foreground font-medium">{name}</span>
                      <ChevronRight className="text-subtle mt-0.5 size-4 shrink-0" aria-hidden />
                    </div>
                    <div className="text-muted-foreground font-mono text-xs">{r.referenceNumber}</div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={r.status} />
                      <PriorityBadge level={r.priority.level} />
                    </div>
                    <div className="text-muted-foreground mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3.5" aria-hidden />
                        {r.locality}
                      </span>
                      <span className="tabular-nums">{formatDate(locale, r.deadlineAt)}</span>
                      <DaysRemaining priority={r.priority} />
                    </div>
                  </div>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Numbered pagination with "Showing x–y of z". Links are plain URLs (work without JavaScript). */
export function Pagination({
  page,
  pageCount,
  total,
  pageSize,
  makeHref,
}: {
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  makeHref: (p: number) => string;
}) {
  const t = useTranslations();
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  // Window of up to 5 page numbers around the current page.
  const start = Math.max(1, Math.min(page - 2, pageCount - 4));
  const pages = Array.from({ length: Math.min(5, pageCount) }, (_, i) => start + i);

  const step = (target: number, disabled: boolean, label: string, icon: React.ReactNode, rel: string) =>
    disabled ? (
      <Button variant="outline" size="sm" disabled aria-label={label}>
        {icon}
      </Button>
    ) : (
      <Button asChild variant="outline" size="sm">
        <Link href={makeHref(target)} rel={rel} aria-label={label}>
          {icon}
        </Link>
      </Button>
    );

  return (
    <nav
      aria-label={t("common.pageOf", { page, count: pageCount })}
      className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3"
    >
      <span className="text-muted-foreground text-[13px] tabular-nums">{t("list.showing", { from, to, total })}</span>
      <div className="flex items-center gap-1">
        {step(page - 1, page <= 1, t("common.previous"), <ChevronLeft aria-hidden />, "prev")}
        {pages.map((p) =>
          p === page ? (
            <span
              key={p}
              aria-current="page"
              className="bg-primary text-primary-foreground flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-[13px] font-medium tabular-nums"
            >
              {p}
            </span>
          ) : (
            <Link
              key={p}
              href={makeHref(p)}
              className="text-foreground flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-[13px] font-medium tabular-nums hover:bg-[#f2f4f7]"
            >
              {p}
            </Link>
          ),
        )}
        {step(page + 1, page >= pageCount, t("common.next"), <ChevronRight aria-hidden />, "next")}
      </div>
    </nav>
  );
}
