import type { WorkflowAction } from "@/generated/prisma/enums";

/** Minimal translator signature shared by server (getTranslations) and client (useTranslations). */
type T = (key: string, values?: Record<string, string | number>) => string;

interface EventLike {
  action: WorkflowAction;
  metadata: unknown;
}

function meta(e: EventLike): Record<string, unknown> {
  return e.metadata && typeof e.metadata === "object" ? (e.metadata as Record<string, unknown>) : {};
}

/** Human-readable, localized description of an audit event (uses its metadata). */
export function describeEvent(translate: unknown, e: EventLike): string {
  const t = translate as T;
  const m = meta(e);
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  switch (e.action) {
    case "DOCUMENT_UPLOADED":
      return t("event.DOCUMENT_UPLOADED", { title: str(m.title) });
    case "DOCUMENT_STATUS_CHANGED":
      return t("event.DOCUMENT_STATUS_CHANGED", { title: str(m.title), status: m.to ? t(`docStatus.${str(m.to)}`) : "" });
    case "CHECK_RECORDED":
      return t("event.CHECK_RECORDED", {
        check: m.checkType ? t(`check.${str(m.checkType)}`) : "",
        result: m.to ? t(`checkResult.${str(m.to)}`) : "",
      });
    case "AI_ANALYSIS_COMPLETED":
    case "AI_ANALYSIS_FAILED": {
      const task = m.task ? t(`ai.task.${str(m.task)}`) : "";
      const demo = m.provider === "demo" ? ` (${t("event.demoProvider")})` : "";
      return t(`event.${e.action}`, { task: task + demo });
    }
    default:
      return t(`event.${e.action}`);
  }
}
