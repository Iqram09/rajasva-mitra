import { useLocale, useTranslations } from "next-intl";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  FilePlus2,
  FileCheck2,
  ListChecks,
  RotateCcw,
  Send,
  UserCog,
  Wallet,
  XCircle,
  Inbox,
  Play,
  MessageSquare,
} from "lucide-react";
import { formatDateTime, formatINR } from "@/lib/format";
import type { ApplicationStatus, Role, WorkflowAction } from "@/generated/prisma/enums";
import { describeEvent } from "./event-text";

export interface TimelineEvent {
  id: string;
  action: WorkflowAction;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus | null;
  remarks: string | null;
  metadata: unknown;
  createdAt: Date;
  actorRole: Role | null;
  actor: { name: string; designation: string } | null;
}

export const EVENT_ICON: Partial<Record<WorkflowAction, typeof Inbox>> = {
  CREATED: Inbox,
  ASSIGNED: UserCog,
  VERIFICATION_STARTED: Play,
  DOCUMENT_UPLOADED: FilePlus2,
  DOCUMENT_STATUS_CHANGED: FileCheck2,
  CHECK_RECORDED: ListChecks,
  INCOME_ENTRY_ADDED: Wallet,
  INCOME_ENTRY_REMOVED: Wallet,
  AI_ANALYSIS_COMPLETED: Bot,
  AI_ANALYSIS_FAILED: Bot,
  AI_FEEDBACK_RECORDED: MessageSquare,
  FORWARDED: Send,
  RETURNED: RotateCcw,
  RESUBMITTED: RotateCcw,
  APPROVED: CheckCircle2,
  REJECTED: XCircle,
};

/** Chronological, append-only audit trail for one application. */
export function Timeline({ events }: { events: TimelineEvent[] }) {
  const t = useTranslations();
  const locale = useLocale();
  if (events.length === 0) return <p className="text-muted-foreground text-sm">{t("history.empty")}</p>;

  return (
    <ol className="relative space-y-5 border-l border-[#e4e7ec] pl-6" data-testid="timeline">
      {events.map((e) => {
        const Icon = EVENT_ICON[e.action] ?? ListChecks;
        const meta = (e.metadata ?? {}) as Record<string, unknown>;
        const corrections = meta.corrections && typeof meta.corrections === "object" ? Object.keys(meta.corrections as object) : [];
        const statusChanged = e.toStatus && e.fromStatus !== e.toStatus;
        return (
          <li key={e.id} className="relative" data-action={e.action}>
            <span
              className="text-navy absolute top-0 -left-[39px] flex size-7 items-center justify-center rounded-full border bg-white shadow-xs"
              aria-hidden
            >
              <Icon className="size-3.5" />
            </span>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <p className="text-foreground text-sm font-medium">{describeEvent(t, e)}</p>
              <time className="text-muted-foreground text-xs tabular-nums" dateTime={new Date(e.createdAt).toISOString()}>
                {formatDateTime(locale, e.createdAt)}
              </time>
            </div>
            <p className="text-muted-foreground text-xs">
              {e.actor ? e.actor.name : t("common.system")}
              {e.actorRole && ` · ${t(`roles.${e.actorRole}`)}`}
            </p>
            {statusChanged && (
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                {e.fromStatus && (
                  <span className="rounded-full border bg-[#f9fafb] px-2 leading-5 text-[#475467]">{t(`status.${e.fromStatus}`)}</span>
                )}
                <ArrowRight className="text-muted-foreground size-3" aria-hidden />
                <span className="text-foreground rounded-full border border-[#b2c3da] bg-[#eef2f7] px-2 leading-5 font-medium">
                  {t(`status.${e.toStatus}`)}
                </span>
              </p>
            )}
            {corrections.length > 0 && (
              <p className="text-muted-foreground mt-1 text-xs">
                {t("event.corrections", {
                  fields: corrections
                    .map((f) => {
                      const c = (meta.corrections as Record<string, { from: unknown; to: unknown }>)[f]!;
                      return f === "declaredAnnualIncome"
                        ? `${t("detail.declaredIncome")}: ${formatINR(locale, Number(c.from))} → ${formatINR(locale, Number(c.to))}`
                        : `${f}: ${String(c.from)} → ${String(c.to)}`;
                    })
                    .join("; "),
                })}
              </p>
            )}
            {e.remarks && (
              <p className="text-foreground mt-2 rounded-lg border-l-2 border-[#b2c3da] bg-[#f9fafb] px-3 py-2 text-sm whitespace-pre-line">
                {e.remarks}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
