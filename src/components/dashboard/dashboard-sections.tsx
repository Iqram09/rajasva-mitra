import { useLocale, useTranslations } from "next-intl";
import {
  AlarmClock,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  FileSearch,
  Gavel,
  History,
  Inbox,
  ListChecks,
  RotateCcw,
  Scale,
  Timer,
  Workflow,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";
import { PriorityBadge } from "@/components/common/badges";
import { EmptyState, InitialsAvatar, Panel, SectionLabel } from "@/components/common/page";
import { displayName } from "@/components/applications/app-link-row";
import { describeEvent } from "@/components/workflow/event-text";
import { stageLabelKey } from "@/components/workflow/stage-label";
import { EVENT_ICON } from "@/components/workflow/timeline";
import { Link } from "@/i18n/navigation";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import type { ApplicationStatus, Role, WorkflowAction } from "@/generated/prisma/enums";
import type { Priority } from "@/lib/workflow/priority";

type Tone = "brand" | "warning" | "danger" | "success" | "neutral";

const TONE: Record<Tone, { chip: string; text: string }> = {
  brand: { chip: "bg-brand-soft text-brand", text: "text-[#1d4ed8]" },
  warning: { chip: "bg-warning-soft text-warning-text", text: "text-warning-text" },
  danger: { chip: "bg-danger-soft text-danger", text: "text-danger" },
  success: { chip: "bg-success-soft text-success", text: "text-success" },
  neutral: { chip: "bg-muted text-[#475467]", text: "text-muted-foreground" },
};

/* ───────────────────────────── KPI cards ───────────────────────────── */

export function KpiCard({
  href,
  label,
  value,
  hint,
  icon: Icon,
  tone,
  emphasis = false,
  testId,
}: {
  href: string;
  label: string;
  value: number;
  hint: string;
  icon: LucideIcon;
  tone: Tone;
  /** Highlights the supporting text when the number needs action (e.g. overdue > 0). */
  emphasis?: boolean;
  testId: string;
}) {
  const locale = useLocale();
  return (
    <li>
      <Link
        href={href}
        className="card group hover:border-input focus-visible:border-brand flex h-full flex-col p-4 transition-[border-color,box-shadow] duration-150 hover:shadow-(--shadow-raised) sm:p-5"
      >
        <span className="flex items-start justify-between gap-3">
          <span className="text-muted-foreground text-sm font-medium">{label}</span>
          <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", TONE[tone].chip)} aria-hidden>
            <Icon className="size-[18px]" />
          </span>
        </span>
        <span className="text-foreground mt-1 text-[28px] leading-none font-semibold tabular-nums sm:text-[32px]" data-testid={testId}>
          {formatNumber(locale, value)}
        </span>
        <span className="mt-3 flex items-end justify-between gap-2 text-xs sm:text-[13px]">
          <span className={cn(emphasis ? cn("font-medium", TONE[tone].text) : "text-muted-foreground")}>{hint}</span>
          <ArrowRight
            className="text-subtle group-hover:text-brand size-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
            aria-hidden
          />
        </span>
      </Link>
    </li>
  );
}

/* ───────────────────────────── Pipeline ───────────────────────────── */

const PIPELINE: { status: ApplicationStatus; key: string; role: Role; Icon: LucideIcon }[] = [
  { status: "RECEIVED", key: "received", role: "CLERK", Icon: Inbox },
  { status: "DOCUMENT_VERIFICATION", key: "verification", role: "CLERK", Icon: FileSearch },
  { status: "SECONDARY_REVIEW", key: "review", role: "REVIEWER", Icon: Scale },
  { status: "FINAL_REVIEW", key: "decision", role: "APPROVING_OFFICER", Icon: Gavel },
];

export function Pipeline({ byStatus }: { byStatus: Partial<Record<ApplicationStatus, number>> }) {
  const t = useTranslations();
  const locale = useLocale();
  const max = Math.max(1, ...PIPELINE.map((s) => byStatus[s.status] ?? 0));
  const returned = byStatus.RETURNED ?? 0;

  return (
    <Panel
      title={t("dashboard.pipeline.title")}
      description={t("dashboard.pipeline.subtitle")}
      icon={Workflow}
      actions={
        returned > 0 && (
          <Link
            href="/applications?status=RETURNED"
            className="border-warning-border bg-warning-soft text-warning-text inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium hover:underline"
          >
            <RotateCcw className="size-3.5" aria-hidden />
            {t("stepper.returned")}: {formatNumber(locale, returned)}
          </Link>
        )
      }
    >
      <ol className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="pipeline">
        {PIPELINE.map((s, i) => {
          const count = byStatus[s.status] ?? 0;
          const stage = t(`stepper.${s.key}`);
          return (
            <li key={s.status} className="relative">
              <Link
                href={`/applications?status=${s.status}`}
                aria-label={`${t("dashboard.pipeline.open", { stage })} — ${t("dashboard.pipeline.count", { count })}`}
                className="group hover:border-brand/40 flex h-full flex-col rounded-lg border bg-[#fcfcfd] p-3 transition-colors duration-150 hover:bg-white sm:p-4"
              >
                <span className="flex items-center gap-2">
                  <span className="text-muted-foreground flex size-6 items-center justify-center rounded-full border bg-white text-xs font-semibold tabular-nums">
                    {i + 1}
                  </span>
                  <s.Icon className="text-muted-foreground size-4" aria-hidden />
                </span>
                <span className="text-foreground mt-3 text-sm leading-snug font-medium">{stage}</span>
                <span className="text-foreground mt-1 text-2xl font-semibold tabular-nums">{formatNumber(locale, count)}</span>
                <span className="bg-muted mt-3 h-1.5 overflow-hidden rounded-full" aria-hidden>
                  <span className="bg-brand block h-full rounded-full" style={{ width: `${(count / max) * 100}%` }} />
                </span>
                <span className="text-muted-foreground mt-2 text-xs">{t(`roles.${s.role}`)}</span>
              </Link>
              {i < PIPELINE.length - 1 && (
                <span
                  className="text-subtle absolute top-1/2 -right-[14px] z-10 hidden size-6 -translate-y-1/2 items-center justify-center rounded-full border bg-white lg:flex"
                  aria-hidden
                >
                  <ChevronRight className="size-3.5" />
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

/* ───────────────────────────── Work queue ───────────────────────────── */

export interface QueueItem {
  id: string;
  referenceNumber: string;
  applicantName: string;
  applicantNameLocal: string | null;
  locality: string;
  deadlineAt: Date;
  status: ApplicationStatus;
  priority: Priority;
}

/** "3 days left" / "2 days overdue", or nothing when the deadline does not apply. */
export function DaysRemaining({ priority, className }: { priority: Priority; className?: string }) {
  const t = useTranslations("time");
  if (priority.level === "CLOSED" || priority.level === "WAITING") return null;
  const overdue = priority.daysRemaining < 0;
  return (
    <span
      className={cn(
        "text-xs",
        overdue ? "text-danger font-medium" : priority.level === "URGENT" ? "text-warning-text font-medium" : "text-muted-foreground",
        className,
      )}
    >
      {overdue ? t("daysOverdue", { days: -priority.daysRemaining }) : t("daysLeft", { days: priority.daysRemaining })}
    </span>
  );
}

function urgencyEdge(level: Priority["level"]) {
  return level === "OVERDUE" ? "before:bg-danger" : level === "URGENT" ? "before:bg-warning" : "before:bg-transparent";
}

export function WorkQueue({ items, total, isAdmin }: { items: QueueItem[]; total: number; isAdmin: boolean }) {
  const t = useTranslations();
  const locale = useLocale();
  const chips = [
    { href: "/tasks", label: t("common.all") },
    { href: "/tasks?priority=OVERDUE", label: t("priority.OVERDUE") },
    { href: "/tasks?priority=URGENT", label: t("priority.URGENT") },
    { href: "/tasks?priority=HIGH", label: t("priority.HIGH") },
  ];
  return (
    <Panel
      title={t("dashboard.myQueue")}
      description={total > 0 ? t("dashboard.queueCount", { count: total }) : undefined}
      icon={ListChecks}
      className="lg:col-span-2"
      bodyClassName="px-0 pb-2"
      actions={
        total > 0 && (
          <Link href="/tasks" className="text-brand inline-flex min-h-8 items-center gap-1 text-sm font-medium hover:underline">
            {t("common.viewAll")}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        )
      }
    >
      {!isAdmin && total > 0 && (
        <div className="flex flex-wrap gap-1.5 px-5 pb-3" aria-label={t("list.filters")}>
          {chips.map((c) => (
            <Link
              key={c.href}
              href={c.href}
              className="text-foreground inline-flex min-h-8 items-center rounded-full border bg-white px-3 text-xs font-medium transition-colors hover:border-[#98a2b3] hover:bg-[#f9fafb]"
            >
              {c.label}
            </Link>
          ))}
        </div>
      )}
      {items.length === 0 ? (
        <EmptyState icon={Inbox} title={t("dashboard.allClear")} text={t("dashboard.myQueueEmpty")} />
      ) : (
        <ul className="border-t" data-testid="my-queue">
          {items.map((a) => {
            const name = displayName(locale, a);
            return (
              <li key={a.id} className="border-b last:border-b-0">
                <Link
                  href={`/applications/${a.id}`}
                  className={cn(
                    "group relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-5 py-3 transition-colors duration-150 hover:bg-[#f9fafb]",
                    "before:absolute before:inset-y-0 before:left-0 before:w-[3px]",
                    urgencyEdge(a.priority.level),
                    "md:grid-cols-[auto_minmax(0,1.6fr)_minmax(0,1.1fr)_minmax(0,1fr)_auto]",
                  )}
                >
                  <InitialsAvatar name={name} />
                  <span className="min-w-0">
                    <span className="text-foreground block truncate text-sm font-medium">{name}</span>
                    <span className="text-muted-foreground block truncate font-mono text-xs">{a.referenceNumber}</span>
                  </span>
                  <span className="hidden min-w-0 md:block">
                    <span className="text-foreground block truncate text-[13px]">{t(stageLabelKey(a.status))}</span>
                    <span className="text-muted-foreground block truncate text-xs">{a.locality}</span>
                  </span>
                  <span className="col-start-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 md:col-start-auto md:flex-col md:items-start md:gap-0.5">
                    <PriorityBadge level={a.priority.level} />
                    <span className="flex items-center gap-1.5">
                      <span className="text-muted-foreground text-xs tabular-nums md:hidden">{formatDate(locale, a.deadlineAt)} ·</span>
                      <DaysRemaining priority={a.priority} />
                    </span>
                  </span>
                  <span className="text-brand col-start-3 row-span-2 row-start-1 inline-flex items-center gap-1 text-sm font-medium md:col-start-auto md:row-span-1 md:row-start-auto">
                    <span className="hidden sm:inline">{t("dashboard.review")}</span>
                    <ChevronRight className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

/* ───────────────────────────── Needs attention ───────────────────────────── */

interface AttentionItem {
  id: string;
  referenceNumber: string;
  applicantName: string;
  applicantNameLocal: string | null;
  reason: string;
  tone: Tone;
  Icon: LucideIcon;
}

export function AttentionPanel({ groups }: { groups: { key: string; items: AttentionItem[] }[] }) {
  const t = useTranslations();
  const locale = useLocale();
  const visible = groups.filter((g) => g.items.length > 0);
  return (
    <Panel title={t("dashboard.attention")} icon={AlarmClock} bodyClassName="px-0 pb-3">
      {visible.length === 0 ? (
        <EmptyState icon={CheckCircle2} title={t("dashboard.allClear")} text={t("dashboard.attentionEmpty")} className="py-6" />
      ) : (
        <div className="space-y-4" data-testid="attention">
          {visible.map((g) => (
            <div key={g.key}>
              <SectionLabel className="px-5 pb-1.5">{t(`dashboard.attentionGroups.${g.key}`)}</SectionLabel>
              <ul>
                {g.items.map((a) => (
                  <li key={a.id}>
                    <Link
                      href={`/applications/${a.id}`}
                      className="group flex items-start gap-3 px-5 py-2 transition-colors duration-150 hover:bg-[#f9fafb]"
                    >
                      <span
                        className={cn("mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg", TONE[a.tone].chip)}
                        aria-hidden
                      >
                        <a.Icon className="size-3.5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="text-foreground block truncate text-sm font-medium">{displayName(locale, a)}</span>
                        <span className="text-muted-foreground block text-xs">
                          <span className="font-mono">{a.referenceNumber}</span> · {a.reason}
                        </span>
                      </span>
                      <ChevronRight className="text-subtle group-hover:text-foreground mt-1.5 size-4 shrink-0" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      <details className="text-muted-foreground mx-5 mt-3 rounded-lg border bg-[#f9fafb] px-3 py-2 text-xs">
        <summary className="text-foreground cursor-pointer font-medium">{t("priority.rulesTitle")}</summary>
        <p className="mt-1">{t("priority.rules")}</p>
      </details>
    </Panel>
  );
}

export const ATTENTION_ICONS = { priority: AlarmClock, upcoming: CalendarClock, corrections: RotateCcw, findings: ClipboardCheck };

/* ───────────────────────────── Recent activity ───────────────────────────── */

export interface ActivityEvent {
  id: string;
  action: WorkflowAction;
  createdAt: Date;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus | null;
  metadata: unknown;
  actor: { name: string } | null;
  actorRole: Role | null;
  application: { id: string; referenceNumber: string };
}

export function ActivityFeed({ events }: { events: ActivityEvent[] }) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <Panel
      title={t("dashboard.recent")}
      icon={History}
      className="lg:col-span-2"
      actions={
        <Link href="/history" className="text-brand inline-flex min-h-8 items-center gap-1 text-sm font-medium hover:underline">
          {t("dashboard.activityAll")}
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      }
    >
      {events.length === 0 ? (
        <EmptyState icon={History} text={t("dashboard.recentEmpty")} />
      ) : (
        <ol className="relative">
          {events.map((e, i) => {
            const Icon = EVENT_ICON[e.action] ?? ListChecks;
            return (
              <li key={e.id} className="relative flex gap-3 pb-4 last:pb-0">
                {i < events.length - 1 && <span className="bg-border absolute top-8 bottom-0 left-[15px] w-px" aria-hidden />}
                <span
                  className="text-navy relative flex size-8 shrink-0 items-center justify-center rounded-full border bg-white"
                  aria-hidden
                >
                  <Icon className="size-4" />
                </span>
                <div className="min-w-0 flex-1 pt-1">
                  <p className="text-foreground text-sm">
                    {describeEvent(t, e)}
                    {e.toStatus && e.fromStatus !== e.toStatus && (
                      <span className="text-muted-foreground"> → {t(`status.${e.toStatus}`)}</span>
                    )}
                  </p>
                  <p className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs">
                    <Link href={`/applications/${e.application.id}`} className="text-brand font-mono hover:underline">
                      {e.application.referenceNumber}
                    </Link>
                    <span aria-hidden>·</span>
                    <span>
                      {e.actor?.name ?? t("common.system")}
                      {e.actorRole && ` (${t(`roles.${e.actorRole}`)})`}
                    </span>
                    <span aria-hidden>·</span>
                    <time dateTime={new Date(e.createdAt).toISOString()} className="tabular-nums">
                      {formatDateTime(locale, e.createdAt)}
                    </time>
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}

/* ───────────────────────────── Processing overview ───────────────────────────── */

export function ProcessingOverview({
  counts,
  last30,
}: {
  counts: { approved: number; rejected: number; returned: number; pending: number };
  last30: { completed: number; avgDays: number | null };
}) {
  const t = useTranslations();
  const locale = useLocale();
  // Outcomes are workflow STATES, so they use the reserved status colours, always with icon + label + number.
  const segments = [
    { key: "approved", label: t("status.APPROVED"), value: counts.approved, bar: "bg-success", Icon: CheckCircle2, text: "text-success" },
    { key: "inProgress", label: t("dashboard.inProgress"), value: counts.pending, bar: "bg-brand", Icon: Timer, text: "text-brand" },
    { key: "returned", label: t("status.RETURNED"), value: counts.returned, bar: "bg-warning", Icon: RotateCcw, text: "text-warning-text" },
    { key: "rejected", label: t("status.REJECTED"), value: counts.rejected, bar: "bg-danger", Icon: XCircle, text: "text-danger" },
  ];
  const total = segments.reduce((s, x) => s + x.value, 0);
  const summary = segments.map((s) => `${s.label}: ${s.value}`).join(", ");

  return (
    <Panel title={t("dashboard.processing")} icon={Timer}>
      <dl className="grid grid-cols-2 gap-3">
        <div className="rounded-lg border bg-[#fcfcfd] p-3">
          <dt className="text-muted-foreground text-xs">{t("dashboard.decisions30")}</dt>
          <dd className="text-foreground mt-1 text-2xl font-semibold tabular-nums">{formatNumber(locale, last30.completed)}</dd>
        </div>
        <div className="rounded-lg border bg-[#fcfcfd] p-3">
          <dt className="text-muted-foreground text-xs">{t("dashboard.avgDecision")}</dt>
          <dd className="text-foreground mt-1 text-2xl font-semibold tabular-nums">
            {last30.avgDays === null ? "—" : t("time.daysDecimal", { value: formatNumber(locale, last30.avgDays, 1) })}
          </dd>
        </div>
      </dl>

      <h3 className="text-foreground mt-5 text-sm font-medium">{t("dashboard.outcomes")}</h3>
      <p className="text-muted-foreground text-xs">{t("dashboard.outcomesNote")}</p>
      {total > 0 && (
        <div
          className="mt-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full"
          role="img"
          aria-label={`${t("dashboard.outcomes")}: ${summary}`}
        >
          {segments
            .filter((s) => s.value > 0)
            .map((s) => (
              <span key={s.key} className={cn("h-full first:rounded-l-full last:rounded-r-full", s.bar)} style={{ flexGrow: s.value }} />
            ))}
        </div>
      )}
      <ul className="mt-3 space-y-1.5">
        {segments.map((s) => (
          <li key={s.key} className="flex items-center justify-between gap-2 text-sm">
            <span className="flex items-center gap-2">
              <s.Icon className={cn("size-4", s.text)} aria-hidden />
              <span className="text-foreground">{s.label}</span>
            </span>
            <span className="text-foreground font-medium tabular-nums">{formatNumber(locale, s.value)}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
