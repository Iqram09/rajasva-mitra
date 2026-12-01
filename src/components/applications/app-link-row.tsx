import { useLocale, useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { PriorityBadge, StatusBadge } from "@/components/common/badges";
import { formatDate } from "@/lib/format";
import type { ApplicationStatus } from "@/generated/prisma/enums";
import type { Priority } from "@/lib/workflow/priority";

export interface CompactApp {
  id: string;
  referenceNumber: string;
  applicantName: string;
  applicantNameLocal: string | null;
  locality: string;
  deadlineAt: Date;
  status: ApplicationStatus;
  priority?: Priority;
}

/** Applicant name in the officer's script where a Devanagari form is on record. */
export function displayName(locale: string, a: { applicantName: string; applicantNameLocal: string | null }) {
  return locale !== "en" && a.applicantNameLocal ? a.applicantNameLocal : a.applicantName;
}

/** Compact, fully clickable row used in dashboard lists. */
export function AppLinkRow({ app, extra }: { app: CompactApp; extra?: React.ReactNode }) {
  const locale = useLocale();
  const t = useTranslations();
  const reason = app.priority?.reasons[0];
  return (
    <li>
      <Link
        href={`/applications/${app.id}`}
        className="group hover:bg-muted focus-visible:bg-muted flex items-center gap-3 rounded-md px-2 py-2.5"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-muted-foreground font-mono text-xs">{app.referenceNumber}</span>
            {app.priority && <PriorityBadge level={app.priority.level} />}
            <StatusBadge status={app.status} />
          </div>
          <div className="mt-0.5 truncate text-sm font-medium">
            {displayName(locale, app)} <span className="text-muted-foreground font-normal">· {app.locality}</span>
          </div>
          <div className="text-muted-foreground text-xs">
            {reason ? t(`priority.reason.${reason.code}`, reason as never) : formatDate(locale, app.deadlineAt)}
            {extra}
          </div>
        </div>
        <ChevronRight className="text-muted-foreground group-hover:text-foreground size-4 shrink-0" aria-hidden />
      </Link>
    </li>
  );
}
