import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import {
  AlarmClock,
  AlertOctagon,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  FileStack,
  Hourglass,
  Inbox,
  RotateCcw,
  Siren,
  Timer,
  XCircle,
} from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader, Panel } from "@/components/common/page";
import { AppLinkRow } from "@/components/applications/app-link-row";
import { describeEvent } from "@/components/workflow/event-text";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/auth/guards";
import { formatDateTime, formatNumber } from "@/lib/format";
import { getDashboard } from "@/services/applications";

export async function generateMetadata({ params }: PageProps<"/[locale]/dashboard">): Promise<Metadata> {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: "dashboard" }))("title") };
}

export default async function DashboardPage({ params }: PageProps<"/[locale]/dashboard">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const t = await getTranslations();
  const data = await getDashboard(user);
  const name = locale !== "en" && user.nameLocal ? user.nameLocal : user.name;

  const stats = [
    { key: "total", value: data.counts.total, Icon: FileStack, tone: "text-navy", href: "/applications" },
    {
      key: "pending",
      value: data.counts.pending,
      Icon: Hourglass,
      tone: "text-blue-700",
      href: "/applications?status=RECEIVED,DOCUMENT_VERIFICATION,SECONDARY_REVIEW,FINAL_REVIEW",
    },
    { key: "urgent", value: data.counts.urgent, Icon: Siren, tone: "text-warning-text", href: "/applications?priority=URGENT" },
    { key: "overdue", value: data.counts.overdue, Icon: AlertOctagon, tone: "text-danger", href: "/applications?priority=OVERDUE" },
    { key: "approved", value: data.counts.approved, Icon: CheckCircle2, tone: "text-success", href: "/applications?status=APPROVED" },
    { key: "rejected", value: data.counts.rejected, Icon: XCircle, tone: "text-danger", href: "/applications?status=REJECTED" },
    { key: "returned", value: data.counts.returned, Icon: RotateCcw, tone: "text-warning-text", href: "/applications?status=RETURNED" },
  ] as const;

  return (
    <>
      <PageHeader
        title={t("dashboard.greeting", { name })}
        subtitle={`${t(`roles.${user.role}`)} · ${t("dashboard.subtitle")}`}
        actions={
          user.role !== "ADMIN" && (
            <Button asChild variant="outline" size="lg">
              <Link href="/tasks">
                <ClipboardList aria-hidden />
                {t("dashboard.openTasks")}
              </Link>
            </Button>
          )
        }
      />

      <section aria-label={t("dashboard.title")}>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7" data-testid="dashboard-stats">
          {stats.map(({ key, value, Icon, tone, href }) => (
            <li key={key}>
              <Link
                href={href}
                className="bg-card hover:border-brand focus-visible:border-brand flex h-full flex-col justify-between rounded-lg border p-3"
              >
                <span className="text-muted-foreground flex items-start justify-between gap-2 text-xs leading-snug">
                  {t(`dashboard.stats.${key}`)}
                  <Icon className={cn("size-4 shrink-0", tone)} aria-hidden />
                </span>
                <span className={cn("mt-2 text-2xl font-semibold tabular-nums", tone)} data-testid={`stat-${key}`}>
                  {formatNumber(locale, value)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="text-muted-foreground mt-2 text-xs">{t("dashboard.statsScope")}</p>
      </section>

      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <Panel
          title={t("dashboard.myQueue")}
          icon={Inbox}
          className="lg:col-span-2"
          actions={
            data.queueTotal > 0 && (
              <Link href="/tasks" className="text-brand text-sm font-medium hover:underline">
                {t("common.viewAll")}
              </Link>
            )
          }
          bodyClassName="p-2"
        >
          {data.queueTotal > 0 && (
            <p className="text-muted-foreground px-2 pb-1 text-xs">{t("dashboard.queueCount", { count: data.queueTotal })}</p>
          )}
          {data.queue.length === 0 ? (
            <EmptyState icon={Inbox} text={t("dashboard.myQueueEmpty")} />
          ) : (
            <ul className="divide-y" data-testid="my-queue">
              {data.queue.map((a) => (
                <AppLinkRow key={a.id} app={a} />
              ))}
            </ul>
          )}
        </Panel>

        <Panel title={t("dashboard.attention")} icon={AlarmClock} bodyClassName="p-2">
          {data.attention.length === 0 ? (
            <EmptyState icon={CheckCircle2} text={t("dashboard.attentionEmpty")} />
          ) : (
            <ul className="divide-y">
              {data.attention.map((a) => (
                <AppLinkRow key={a.id} app={a} />
              ))}
            </ul>
          )}
          <details className="bg-muted/40 text-muted-foreground mx-2 mt-2 rounded-md border px-3 py-2 text-xs">
            <summary className="text-foreground cursor-pointer font-medium">{t("priority.rulesTitle")}</summary>
            <p className="mt-1">{t("priority.rules")}</p>
          </details>
        </Panel>

        <Panel title={t("dashboard.upcoming")} icon={CalendarClock} bodyClassName="p-2">
          {data.upcoming.length === 0 ? (
            <EmptyState text={t("dashboard.upcomingEmpty")} />
          ) : (
            <ul className="divide-y">
              {data.upcoming.map((a) => (
                <AppLinkRow key={a.id} app={a} />
              ))}
            </ul>
          )}
        </Panel>

        <Panel title={t("dashboard.awaiting")} icon={RotateCcw} bodyClassName="p-2">
          {data.awaitingCorrection.length === 0 ? (
            <EmptyState text={t("dashboard.awaitingEmpty")} />
          ) : (
            <ul className="divide-y">
              {data.awaitingCorrection.map((a) => (
                <AppLinkRow
                  key={a.id}
                  app={a}
                  extra={
                    a.returnedFromStatus ? <> · {t("dashboard.returnedFrom", { stage: t(`status.${a.returnedFromStatus}`) })}</> : null
                  }
                />
              ))}
            </ul>
          )}
        </Panel>

        <Panel title={t("dashboard.processing")} icon={Timer}>
          {data.last30.completed === 0 ? (
            <EmptyState text={t("dashboard.noCompleted")} />
          ) : (
            <div className="space-y-1 text-sm">
              <p className="text-navy text-2xl font-semibold tabular-nums">{formatNumber(locale, data.last30.completed)}</p>
              <p className="text-muted-foreground">{t("dashboard.completedLast30", { count: data.last30.completed })}</p>
              {data.last30.avgDays !== null && <p>{t("dashboard.avgDays", { days: formatNumber(locale, data.last30.avgDays, 1) })}</p>}
            </div>
          )}
        </Panel>

        <Panel title={t("dashboard.recent")} icon={ClipboardList} className="lg:col-span-3" bodyClassName="p-0">
          {data.recent.length === 0 ? (
            <EmptyState text={t("dashboard.recentEmpty")} />
          ) : (
            <ul className="divide-y">
              {data.recent.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2.5 text-sm">
                  <span className="text-muted-foreground w-40 shrink-0 text-xs tabular-nums">{formatDateTime(locale, e.createdAt)}</span>
                  <Link href={`/applications/${e.application.id}`} className="text-brand font-mono text-xs hover:underline">
                    {e.application.referenceNumber}
                  </Link>
                  <span className="min-w-0 flex-1">
                    {describeEvent(t, e)}
                    {e.toStatus && e.fromStatus !== e.toStatus && (
                      <span className="text-muted-foreground"> → {t(`status.${e.toStatus}`)}</span>
                    )}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {e.actor?.name ?? t("common.system")}
                    {e.actorRole && ` · ${t(`roles.${e.actorRole}`)}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
