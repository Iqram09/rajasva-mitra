import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AlertOctagon, CheckCircle2, ClipboardList, FilePlus2, FileStack, Hourglass, RotateCcw, Siren, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ActivityFeed,
  ATTENTION_ICONS,
  AttentionPanel,
  KpiCard,
  Pipeline,
  ProcessingOverview,
  WorkQueue,
} from "@/components/dashboard/dashboard-sections";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/auth/guards";
import { hasPermission } from "@/lib/auth/permissions";
import { formatLongDate, formatNumber } from "@/lib/format";
import { getDashboard } from "@/services/applications";

export async function generateMetadata({ params }: PageProps<"/[locale]/dashboard">): Promise<Metadata> {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: "dashboard" }))("title") };
}

const ACTIVE = "RECEIVED,DOCUMENT_VERIFICATION,SECONDARY_REVIEW,FINAL_REVIEW";

export default async function DashboardPage({ params }: PageProps<"/[locale]/dashboard">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const t = await getTranslations();
  const data = await getDashboard(user);
  const name = locale !== "en" && user.nameLocal ? user.nameLocal : user.name;
  const isAdmin = user.role === "ADMIN";
  const canCreate = hasPermission(user.role, "application:create");
  const { counts } = data;

  // "Needs attention": each application appears once, under its most pressing reason.
  const seen = new Set<string>();
  const take = <T extends { id: string }>(rows: T[], n = 4) =>
    rows.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true))).slice(0, n);
  const reasonOf = (p: (typeof data.attention)[number]["priority"]) => {
    const r = p.reasons[0];
    return r ? t(`priority.reason.${r.code}`, r as never) : "";
  };
  const groups = [
    {
      key: "priority",
      items: take(data.attention).map((a) => ({
        ...a,
        reason: reasonOf(a.priority),
        tone: a.priority.level === "OVERDUE" ? ("danger" as const) : ("warning" as const),
        Icon: ATTENTION_ICONS.priority,
      })),
    },
    {
      key: "findings",
      items: take(data.findings).map((a) => ({
        ...a,
        reason: t("dashboard.findingsReason", { count: a.openChecks }),
        tone: "warning" as const,
        Icon: ATTENTION_ICONS.findings,
      })),
    },
    {
      key: "upcoming",
      items: take(data.upcoming, 3).map((a) => ({
        ...a,
        reason: reasonOf(a.priority),
        tone: "brand" as const,
        Icon: ATTENTION_ICONS.upcoming,
      })),
    },
    {
      key: "corrections",
      items: take(data.awaitingCorrection, 3).map((a) => ({
        ...a,
        reason: a.returnedFromStatus ? t("dashboard.returnedFrom", { stage: t(`status.${a.returnedFromStatus}`) }) : t("status.RETURNED"),
        tone: "neutral" as const,
        Icon: ATTENTION_ICONS.corrections,
      })),
    },
  ];

  const secondary = [
    { key: "total", value: counts.total, href: "/applications", Icon: FileStack },
    { key: "returned", value: counts.returned, href: "/applications?status=RETURNED", Icon: RotateCcw },
    { key: "rejected", value: counts.rejected, href: "/applications?status=REJECTED", Icon: XCircle },
  ] as const;

  return (
    <div className="space-y-6">
      {/* A — Welcome */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-muted-foreground text-sm">{formatLongDate(locale, new Date())}</p>
          <h1 className="text-foreground mt-1 text-[26px] leading-tight font-semibold sm:text-[30px] [&:lang(en)]:tracking-tight">
            {t("dashboard.greeting", { name })}
          </h1>
          <p className="text-muted-foreground mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span className="border-info-border bg-info-soft rounded-full border px-2 text-xs leading-5 font-medium text-[#1d4ed8]">
              {t(`roles.${user.role}`)}
            </span>
            {!isAdmin && (
              <span>
                {t("dashboard.summary", { queue: data.queueTotal })} {t("dashboard.summaryAttention", { count: data.attention.length })}
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!isAdmin && (
            <Button asChild size="lg">
              <Link href="/tasks">
                <ClipboardList aria-hidden />
                {t("dashboard.openTasks")}
              </Link>
            </Button>
          )}
          {/* The header carries this button from 640px up; on phones it lives here. */}
          {canCreate && (
            <Button asChild size="lg" variant="outline" className="sm:hidden">
              <Link href="/applications/new">
                <FilePlus2 aria-hidden />
                {t("nav.newApplication")}
              </Link>
            </Button>
          )}
        </div>
      </section>

      {/* B — Primary KPIs, then secondary counts */}
      <section aria-label={t("dashboard.title")} className="space-y-3">
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4" data-testid="dashboard-stats">
          <KpiCard
            href={`/applications?status=${ACTIVE}`}
            label={t("dashboard.stats.pending")}
            value={counts.pending}
            hint={t("dashboard.kpiHint.pending")}
            icon={Hourglass}
            tone="brand"
            testId="stat-pending"
          />
          <KpiCard
            href="/applications?priority=URGENT"
            label={t("dashboard.stats.urgent")}
            value={counts.urgent}
            hint={t("dashboard.kpiHint.urgent")}
            icon={Siren}
            tone="warning"
            emphasis={counts.urgent > 0}
            testId="stat-urgent"
          />
          <KpiCard
            href="/applications?priority=OVERDUE"
            label={t("dashboard.stats.overdue")}
            value={counts.overdue}
            hint={t("dashboard.kpiHint.overdue")}
            icon={AlertOctagon}
            tone="danger"
            emphasis={counts.overdue > 0}
            testId="stat-overdue"
          />
          <KpiCard
            href="/applications?status=APPROVED"
            label={t("dashboard.stats.approved")}
            value={counts.approved}
            hint={t("dashboard.kpiHint.approved")}
            icon={CheckCircle2}
            tone="success"
            testId="stat-approved"
          />
        </ul>
        <div className="flex flex-wrap items-center gap-2">
          {secondary.map((s) => (
            <Link
              key={s.key}
              href={s.href}
              className="text-foreground inline-flex min-h-9 items-center gap-2 rounded-lg border bg-white px-3 text-sm shadow-xs transition-colors hover:border-[#98a2b3]"
            >
              <s.Icon className="text-muted-foreground size-4" aria-hidden />
              <span className="text-muted-foreground">{t(`dashboard.stats.${s.key}`)}</span>
              <span className="font-semibold tabular-nums" data-testid={`stat-${s.key}`}>
                {formatNumber(locale, s.value)}
              </span>
            </Link>
          ))}
          <p className="text-muted-foreground text-xs sm:ml-auto">{t("dashboard.statsScope")}</p>
        </div>
      </section>

      {/* C — Workflow pipeline */}
      <Pipeline byStatus={data.byStatus} />

      {/* D + E — Work queue and what needs attention */}
      <div className="grid gap-6 lg:grid-cols-3 lg:items-start">
        <WorkQueue items={data.queue} total={data.queueTotal} isAdmin={isAdmin} />
        <AttentionPanel groups={groups} />
      </div>

      {/* F + G — Recent activity and processing overview */}
      <div className="grid gap-6 lg:grid-cols-3 lg:items-start">
        <ActivityFeed events={data.recent.slice(0, 6)} />
        <ProcessingOverview counts={counts} last30={data.last30} />
      </div>
    </div>
  );
}
