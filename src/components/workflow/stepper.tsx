import { useLocale, useTranslations } from "next-intl";
import { Check, CircleDot, RotateCcw, X } from "lucide-react";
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
    <nav aria-label={t("stepper.title")} className="card px-5 py-4">
      <h2 className="text-muted-foreground mb-3 text-xs font-semibold [&:lang(en)]:tracking-wide [&:lang(en)]:uppercase">
        {t("stepper.title")}
      </h2>
      <ol className="grid gap-0 sm:grid-cols-4 sm:gap-3" data-testid="workflow-stepper">
        {STEPS.map((step, i) => {
          const done = i < currentIndex;
          const current = i === currentIndex;
          const returnedHere = status === "RETURNED" && current;
          const ev = done ? completion(step.status) : undefined;
          const state = done ? "done" : current ? (returnedHere ? "returned" : "current") : "upcoming";
          const last = i === STEPS.length - 1;
          return (
            <li
              key={step.status}
              className="relative flex gap-3 pb-4 last:pb-0 sm:flex-col sm:gap-2 sm:pb-0"
              aria-current={current ? "step" : undefined}
              data-state={state}
            >
              {/* Connector: vertical on phones, horizontal from 640px. */}
              {!last && (
                <span
                  className={cn(
                    "absolute top-8 bottom-0 left-[15px] w-0.5 sm:top-[15px] sm:right-[-12px] sm:bottom-auto sm:left-10 sm:h-0.5 sm:w-auto",
                    done ? "bg-success" : "bg-[#e4e7ec]",
                  )}
                  aria-hidden
                />
              )}
              <span
                className={cn(
                  "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border-2 bg-white transition-colors",
                  done && "border-success bg-success text-white",
                  current && !returnedHere && "border-brand text-brand ring-brand/15 ring-4",
                  returnedHere && "border-warning bg-warning-soft text-warning-text ring-warning/15 ring-4",
                  state === "upcoming" && "border-[#d0d5dd] text-[#98a2b3]",
                )}
                aria-hidden
              >
                {done ? (
                  <Check className="size-4" strokeWidth={3} />
                ) : returnedHere ? (
                  <RotateCcw className="size-3.5" />
                ) : current ? (
                  <CircleDot className="size-4" />
                ) : (
                  <span className="text-xs font-semibold tabular-nums">{i + 1}</span>
                )}
              </span>
              <div className="min-w-0 pt-1 sm:pt-0">
                <div
                  className={cn("text-sm font-semibold", state === "upcoming" ? "text-muted-foreground font-medium" : "text-foreground")}
                >
                  {t(`stepper.${step.key}`)}
                </div>
                <div className="text-muted-foreground text-xs">
                  <span
                    className={cn(current && !returnedHere && "text-brand font-medium", returnedHere && "text-warning-text font-medium")}
                  >
                    {done && t("stepper.done")}
                    {current && !returnedHere && t("stepper.current")}
                    {returnedHere && t("stepper.returned")}
                    {state === "upcoming" && t("stepper.upcoming")}
                  </span>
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
            "mt-4 flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium",
            status === "APPROVED"
              ? "border-success-border bg-success-soft text-success"
              : "border-danger-border bg-danger-soft text-danger",
          )}
        >
          {status === "APPROVED" ? <Check className="size-4" aria-hidden /> : <X className="size-4" aria-hidden />}
          {t(`status.${status}`)}
        </p>
      )}
    </nav>
  );
}
