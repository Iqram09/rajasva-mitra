import { useTranslations } from "next-intl";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpCircle,
  CheckCircle2,
  Circle,
  CircleDashed,
  Clock,
  FileSearch,
  Hourglass,
  Inbox,
  MinusCircle,
  RotateCcw,
  Scale,
  XCircle,
} from "lucide-react";
import { cn } from "cn";
import type { ApplicationStatus, CheckResult, DocumentStatus } from "@/generated/prisma/enums";
import type { PriorityLevel } from "@/lib/workflow/priority";

/**
 * Status is always communicated with an icon AND text, never colour alone.
 */
const base = "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap";

const STATUS_STYLE: Record<ApplicationStatus, { cls: string; Icon: typeof Circle }> = {
  RECEIVED: { cls: "border-slate-300 bg-slate-50 text-slate-700", Icon: Inbox },
  DOCUMENT_VERIFICATION: { cls: "border-blue-200 bg-info-soft text-blue-800", Icon: FileSearch },
  SECONDARY_REVIEW: { cls: "border-indigo-200 bg-indigo-50 text-indigo-800", Icon: Scale },
  FINAL_REVIEW: { cls: "border-navy/30 bg-navy/5 text-navy", Icon: Scale },
  RETURNED: { cls: "border-amber-300 bg-warning-soft text-warning-text", Icon: RotateCcw },
  APPROVED: { cls: "border-green-300 bg-success-soft text-success", Icon: CheckCircle2 },
  REJECTED: { cls: "border-red-300 bg-danger-soft text-danger", Icon: XCircle },
};

export function StatusBadge({ status, className }: { status: ApplicationStatus; className?: string }) {
  const t = useTranslations("status");
  const { cls, Icon } = STATUS_STYLE[status];
  return (
    <span className={cn(base, cls, className)} data-status={status}>
      <Icon className="size-3.5" aria-hidden />
      {t(status)}
    </span>
  );
}

const PRIORITY_STYLE: Record<PriorityLevel, { cls: string; Icon: typeof Circle }> = {
  OVERDUE: { cls: "border-red-300 bg-danger-soft text-danger", Icon: AlertOctagon },
  URGENT: { cls: "border-amber-300 bg-warning-soft text-warning-text", Icon: AlertTriangle },
  HIGH: { cls: "border-blue-200 bg-info-soft text-blue-800", Icon: ArrowUpCircle },
  NORMAL: { cls: "border-slate-200 bg-white text-slate-600", Icon: Clock },
  WAITING: { cls: "border-slate-200 bg-slate-50 text-slate-600", Icon: Hourglass },
  CLOSED: { cls: "border-slate-200 bg-slate-50 text-slate-500", Icon: CheckCircle2 },
};

export function PriorityBadge({ level, className }: { level: PriorityLevel; className?: string }) {
  const t = useTranslations("priority");
  const { cls, Icon } = PRIORITY_STYLE[level];
  return (
    <span className={cn(base, cls, className)} data-priority={level}>
      <Icon className="size-3.5" aria-hidden />
      {t(level)}
    </span>
  );
}

const RESULT_STYLE: Record<CheckResult, { cls: string; Icon: typeof Circle }> = {
  PENDING: { cls: "border-slate-200 bg-white text-slate-600", Icon: CircleDashed },
  VERIFIED: { cls: "border-green-300 bg-success-soft text-success", Icon: CheckCircle2 },
  NEEDS_CLARIFICATION: { cls: "border-amber-300 bg-warning-soft text-warning-text", Icon: AlertTriangle },
  MISSING: { cls: "border-red-300 bg-danger-soft text-danger", Icon: XCircle },
  NOT_APPLICABLE: { cls: "border-slate-200 bg-slate-50 text-slate-600", Icon: MinusCircle },
};

export function CheckResultBadge({ result }: { result: CheckResult }) {
  const t = useTranslations("checkResult");
  const { cls, Icon } = RESULT_STYLE[result];
  return (
    <span className={cn(base, cls)}>
      <Icon className="size-3.5" aria-hidden />
      {t(result)}
    </span>
  );
}

const DOC_STYLE: Record<DocumentStatus, { cls: string; Icon: typeof Circle }> = {
  PENDING: { cls: "border-slate-200 bg-white text-slate-600", Icon: CircleDashed },
  VERIFIED: { cls: "border-green-300 bg-success-soft text-success", Icon: CheckCircle2 },
  NEEDS_CLARIFICATION: { cls: "border-amber-300 bg-warning-soft text-warning-text", Icon: AlertTriangle },
  INVALID: { cls: "border-red-300 bg-danger-soft text-danger", Icon: XCircle },
};

export function DocumentStatusBadge({ status }: { status: DocumentStatus }) {
  const t = useTranslations("docStatus");
  const { cls, Icon } = DOC_STYLE[status];
  return (
    <span className={cn(base, cls)}>
      <Icon className="size-3.5" aria-hidden />
      {t(status)}
    </span>
  );
}

const SEVERITY_STYLE = {
  LOW: { cls: "border-slate-200 bg-slate-50 text-slate-700", Icon: Circle },
  MEDIUM: { cls: "border-amber-300 bg-warning-soft text-warning-text", Icon: AlertTriangle },
  HIGH: { cls: "border-red-300 bg-danger-soft text-danger", Icon: AlertOctagon },
} as const;

export function SeverityBadge({ severity }: { severity: keyof typeof SEVERITY_STYLE }) {
  const t = useTranslations("ai.severity");
  const { cls, Icon } = SEVERITY_STYLE[severity];
  return (
    <span className={cn(base, cls)}>
      <Icon className="size-3.5" aria-hidden />
      {t(severity)}
    </span>
  );
}
