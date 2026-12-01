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
  Gavel,
  Hourglass,
  Inbox,
  Info,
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
const base = "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs leading-5 font-medium whitespace-nowrap";

const STATUS_STYLE: Record<ApplicationStatus, { cls: string; Icon: typeof Circle }> = {
  RECEIVED: { cls: "border-[#d0d5dd] bg-[#f9fafb] text-[#344054]", Icon: Inbox },
  DOCUMENT_VERIFICATION: { cls: "border-info-border bg-info-soft text-[#1d4ed8]", Icon: FileSearch },
  SECONDARY_REVIEW: { cls: "border-[#c7d7fe] bg-[#eef4ff] text-[#3538cd]", Icon: Scale },
  FINAL_REVIEW: { cls: "border-[#b2c3da] bg-[#eef2f7] text-navy", Icon: Gavel },
  RETURNED: { cls: "border-warning-border bg-warning-soft text-warning-text", Icon: RotateCcw },
  APPROVED: { cls: "border-success-border bg-success-soft text-success", Icon: CheckCircle2 },
  REJECTED: { cls: "border-danger-border bg-danger-soft text-danger", Icon: XCircle },
};

export function StatusBadge({ status, className }: { status: ApplicationStatus; className?: string }) {
  const t = useTranslations("status");
  const { cls, Icon } = STATUS_STYLE[status];
  return (
    <span className={cn(base, cls, className)} data-status={status}>
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {t(status)}
    </span>
  );
}

const PRIORITY_STYLE: Record<PriorityLevel, { cls: string; Icon: typeof Circle }> = {
  OVERDUE: { cls: "border-danger-border bg-danger-soft text-danger", Icon: AlertOctagon },
  URGENT: { cls: "border-warning-border bg-warning-soft text-warning-text", Icon: AlertTriangle },
  HIGH: { cls: "border-info-border bg-info-soft text-[#1d4ed8]", Icon: ArrowUpCircle },
  NORMAL: { cls: "border-border bg-white text-[#475467]", Icon: Clock },
  WAITING: { cls: "border-border bg-[#f9fafb] text-[#475467]", Icon: Hourglass },
  CLOSED: { cls: "border-border bg-[#f9fafb] text-[#475467]", Icon: CheckCircle2 },
};

export function PriorityBadge({ level, className }: { level: PriorityLevel; className?: string }) {
  const t = useTranslations("priority");
  const { cls, Icon } = PRIORITY_STYLE[level];
  return (
    <span className={cn(base, cls, className)} data-priority={level}>
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {t(level)}
    </span>
  );
}

const RESULT_STYLE: Record<CheckResult, { cls: string; Icon: typeof Circle }> = {
  PENDING: { cls: "border-border bg-white text-[#475467]", Icon: CircleDashed },
  VERIFIED: { cls: "border-success-border bg-success-soft text-success", Icon: CheckCircle2 },
  NEEDS_CLARIFICATION: { cls: "border-warning-border bg-warning-soft text-warning-text", Icon: AlertTriangle },
  MISSING: { cls: "border-danger-border bg-danger-soft text-danger", Icon: XCircle },
  NOT_APPLICABLE: { cls: "border-border bg-[#f9fafb] text-[#475467]", Icon: MinusCircle },
};

export function CheckResultBadge({ result }: { result: CheckResult }) {
  const t = useTranslations("checkResult");
  const { cls, Icon } = RESULT_STYLE[result];
  return (
    <span className={cn(base, cls)}>
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {t(result)}
    </span>
  );
}

const DOC_STYLE: Record<DocumentStatus, { cls: string; Icon: typeof Circle }> = {
  PENDING: { cls: "border-border bg-white text-[#475467]", Icon: CircleDashed },
  VERIFIED: { cls: "border-success-border bg-success-soft text-success", Icon: CheckCircle2 },
  NEEDS_CLARIFICATION: { cls: "border-warning-border bg-warning-soft text-warning-text", Icon: AlertTriangle },
  INVALID: { cls: "border-danger-border bg-danger-soft text-danger", Icon: XCircle },
};

export function DocumentStatusBadge({ status }: { status: DocumentStatus }) {
  const t = useTranslations("docStatus");
  const { cls, Icon } = DOC_STYLE[status];
  return (
    <span className={cn(base, cls)}>
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {t(status)}
    </span>
  );
}

const SEVERITY_STYLE = {
  LOW: { cls: "border-info-border bg-info-soft text-[#1d4ed8]", Icon: Info },
  MEDIUM: { cls: "border-warning-border bg-warning-soft text-warning-text", Icon: AlertTriangle },
  HIGH: { cls: "border-danger-border bg-danger-soft text-danger", Icon: AlertOctagon },
} as const;

export function SeverityBadge({ severity }: { severity: keyof typeof SEVERITY_STYLE }) {
  const t = useTranslations("ai.severity");
  const { cls, Icon } = SEVERITY_STYLE[severity];
  return (
    <span className={cn(base, cls)}>
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {t(severity)}
    </span>
  );
}
