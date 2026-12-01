import { useLocale, useTranslations } from "next-intl";
import { Check, CircleDot, Circle, RotateCcw, X } from "lucide-react";
import { cn } from "cn";
import { formatDateTime } from "@/lib/format";
import type { ApplicationStatus, Role, WorkflowAction } from "@/generated/prisma/enums";

interface StepEvent {
  action: WorkflowAction;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus | null;
  createdAt: Date;
  actor: { name: string } | null;
}

const STEPS: { status: ApplicationStatus; key: string; role: Role | null }[] = [
  { status: "RECEIVED", key: "received", role: "CLERK" },
  { status: "DOCUMENT_VERIFICATION", key: "verification", role: "CLERK" },
  { status: "SECONDARY_REVIEW", key: "review", role: "REVIEWER" },
  { status: "FINAL_REVIEW", key: "decision", role: "APPROVING_OFFICER" },
];

/**
 * Visual workflow stepper. Each step shows who completed it and when (taken from the
 * audit trail), so the stepper can never disagree with the history.
 */
export function WorkflowStepper({
  status,
  returnedFrom,
  events,
}: {
  status: ApplicationStatus;
  returnedFrom: ApplicationStatus | null;
  events: StepEvent[];
}) {
  const t = useTranslations();
  const locale = useLocale();
  const effective = status === "RETURNED" ? (returnedFrom ?? "DOCUMENT_VERIFICATION") : status;
  const finished = status === "APPROVED" || status === "REJECTED";
  const currentIndex = finished ? STEPS.length : STEPS.findIndex((s) => s.status === effective);

  // Most recent event that moved the application OUT of each step.
  const completion = (s: ApplicationStatus) =>
    [...events].reverse().find((e) => e.fromStatus === s && e.toStatus !== s && e.toStatus !== "RETURNED");

  return (
    <nav aria-label={t("stepper.title")} className="bg-card rounded-lg border p-3 sm:p-4">
      <ol className="grid gap-3 sm:grid-cols-4 sm:gap-2" data-testid="workflow-stepper">
        {STEPS.map((step, i) => {
          const done = i < currentIndex;
          const current = i === currentIndex;
          const returnedHere = status === "RETURNED" && current;
          const ev = done ? completion(step.status) : undefined;
          const state = done ? "done" : current ? (returnedHere ? "returned" : "current") : "upcoming";
          return (
            <li
              key={step.status}
              className="flex items-start gap-2.5 sm:flex-col sm:gap-1.5"
              aria-current={current ? "step" : undefined}
              data-state={state}
            >
              <div className="flex items-center gap-2 sm:w-full">
                <span
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-full border-2",
                    done && "border-success bg-success text-white",
                    current && !returnedHere && "border-brand bg-info-soft text-brand",
                    returnedHere && "border-warning bg-warning-soft text-warning-text",
                    state === "upcoming" && "border-slate-300 bg-white text-slate-400",
                  )}
                  aria-hidden
                >
                  {done ? (
                    <Check className="size-4" />
                  ) : returnedHere ? (
                    <RotateCcw className="size-3.5" />
                  ) : current ? (
                    <CircleDot className="size-4" />
                  ) : (
                    <Circle className="size-3" />
                  )}
                </span>
                {i < STEPS.length - 1 && (
                  <span className={cn("hidden h-0.5 flex-1 sm:block", done ? "bg-success" : "bg-slate-200")} aria-hidden />
                )}
              </div>
              <div className="min-w-0">
                <div className={cn("text-sm font-medium", state === "upcoming" && "text-muted-foreground")}>{t(`stepper.${step.key}`)}</div>
                <div className="text-muted-foreground text-xs">
                  {done && t("stepper.done")}
                  {current && !returnedHere && t("stepper.current")}
                  {returnedHere && t("stepper.returned")}
                  {state === "upcoming" && t("stepper.upcoming")}
                  {step.role && <> · {t(`roles.${step.role}`)}</>}
                </div>
                {ev && (
                  <div className="text-muted-foreground text-xs">
                    {ev.actor && t("stepper.by", { name: ev.actor.name })} · {formatDateTime(locale, ev.createdAt)}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {finished && (
        <p
          className={cn(
            "mt-3 flex items-center gap-2 border-t pt-3 text-sm font-medium",
            status === "APPROVED" ? "text-success" : "text-danger",
          )}
        >
          {status === "APPROVED" ? <Check className="size-4" aria-hidden /> : <X className="size-4" aria-hidden />}
          {t(`status.${status}`)}
        </p>
      )}
    </nav>
  );
}
