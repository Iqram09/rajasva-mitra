"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Loader2, MessageSquarePlus, Save } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CheckResultBadge } from "@/components/common/badges";
import { recordCheckAction } from "@/features/applications/actions";
import { useServerAction } from "@/hooks/use-server-action";
import { formatDateTime } from "@/lib/format";
import { STAGE_CHECKS } from "@/lib/workflow/checks";
import type { CheckResult, CheckType, Stage } from "@/generated/prisma/enums";

export interface CheckView {
  checkType: CheckType;
  result: CheckResult;
  remarks: string | null;
  verifiedAt: Date | null;
  verifiedBy: { name: string } | null;
}

const OPTIONS: CheckResult[] = ["VERIFIED", "NEEDS_CLARIFICATION", "MISSING", "NOT_APPLICABLE"];
const NEEDS_REMARK: CheckResult[] = ["NEEDS_CLARIFICATION", "MISSING"];

/**
 * One checklist row. "Verified" / "Not applicable" are saved with a single click;
 * "Needs clarification" / "Missing" open a mandatory remarks box first.
 */
function CheckRow({
  applicationId,
  check,
  editable,
  allowNA,
}: {
  applicationId: string;
  check: CheckView;
  editable: boolean;
  allowNA: boolean;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const { pending, run } = useServerAction();
  const [draft, setDraft] = useState<CheckResult | null>(null);
  const [remarks, setRemarks] = useState(check.remarks ?? "");
  const [noteOpen, setNoteOpen] = useState(false);
  const name = `check-${check.checkType}`;
  const editing = draft !== null || noteOpen;
  const target = draft ?? check.result;
  const remarkMissing = NEEDS_REMARK.includes(target) && !remarks.trim();

  function save(result: CheckResult, text: string) {
    run(() => recordCheckAction({ applicationId, checkType: check.checkType, result, remarks: text.trim() || undefined }), {
      onSuccess: () => {
        setDraft(null);
        setNoteOpen(false);
      },
    });
  }

  function choose(o: CheckResult) {
    if (NEEDS_REMARK.includes(o)) {
      setDraft(o);
      return;
    }
    if (o === check.result && !noteOpen) return;
    save(o, noteOpen ? remarks : "");
  }

  return (
    <li className="py-3" data-testid={`check-${check.checkType}`} data-result={check.result}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium" id={`${name}-label`}>
            {t(`check.${check.checkType}`)}
          </p>
          <p className="text-muted-foreground text-xs">{t(`checkHint.${check.checkType}`)}</p>
        </div>
        <CheckResultBadge result={check.result} />
      </div>

      {editable && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-labelledby={`${name}-label`}>
          {OPTIONS.filter((o) => o !== "NOT_APPLICABLE" || allowNA).map((o) => (
            <button
              key={o}
              type="button"
              disabled={pending}
              aria-pressed={target === o}
              onClick={() => choose(o)}
              data-testid={`set-${check.checkType}-${o}`}
              className={cn(
                "min-h-9 rounded-md border px-2.5 text-xs font-medium transition-colors disabled:opacity-60",
                target === o ? "border-navy bg-navy text-white" : "hover:bg-muted bg-white",
              )}
            >
              {t(`checkResult.${o}`)}
            </button>
          ))}
          {pending && <Loader2 className="text-muted-foreground size-4 animate-spin" aria-hidden />}
          {!editing && (
            <button
              type="button"
              onClick={() => setNoteOpen(true)}
              className="text-brand ml-1 inline-flex min-h-9 items-center gap-1 px-1 text-xs hover:underline"
            >
              <MessageSquarePlus className="size-3.5" aria-hidden /> {t("common.remarks")}
            </button>
          )}
        </div>
      )}

      {editable && editing && (
        <div className="mt-2 space-y-2">
          <Textarea
            rows={2}
            autoFocus
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder={t("checklist.remarksPlaceholder")}
            aria-label={`${t("common.remarks")}: ${t(`check.${check.checkType}`)}`}
            aria-invalid={remarkMissing}
            className="text-sm"
            data-testid={`remarks-${check.checkType}`}
          />
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              disabled={pending || remarkMissing || target === "PENDING"}
              onClick={() => save(target, remarks)}
              data-testid={`save-${check.checkType}`}
            >
              {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
              {t("checklist.record")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setDraft(null);
                setNoteOpen(false);
                setRemarks(check.remarks ?? "");
              }}
            >
              {t("common.cancel")}
            </Button>
          </div>
        </div>
      )}

      {!editing && check.remarks && <p className="text-foreground/90 mt-1 text-sm whitespace-pre-line">{check.remarks}</p>}
      {check.verifiedBy && check.verifiedAt && (
        <p className="text-muted-foreground mt-1 text-xs">
          {t("checklist.lastBy", {
            result: t(`checkResult.${check.result}`),
            name: check.verifiedBy.name,
            date: formatDateTime(locale, check.verifiedAt),
          })}
        </p>
      )}
    </li>
  );
}

export function Checklist({
  applicationId,
  stage,
  checks,
  editable,
}: {
  applicationId: string;
  stage: Stage;
  checks: CheckView[];
  editable: boolean;
}) {
  const t = useTranslations();
  const defs = STAGE_CHECKS[stage];
  const passing = defs.filter((d) => {
    const c = checks.find((x) => x.checkType === d.type);
    return c && (c.result === "VERIFIED" || (c.result === "NOT_APPLICABLE" && d.allowNotApplicable));
  }).length;
  return (
    <div>
      <div className="mb-2 flex items-center gap-3">
        <div
          className="bg-muted h-2 flex-1 overflow-hidden rounded-full"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={defs.length}
          aria-valuenow={passing}
          aria-label={t("checklist.progress", { passing, total: defs.length })}
        >
          <div className="bg-success h-full rounded-full transition-all" style={{ width: `${(passing / defs.length) * 100}%` }} />
        </div>
        <span className="text-muted-foreground text-xs tabular-nums" data-testid="checklist-progress">
          {t("checklist.progress", { passing, total: defs.length })}
        </span>
      </div>
      {!editable && <p className="bg-muted text-muted-foreground mb-2 rounded-md px-3 py-2 text-xs">{t("checklist.readOnly")}</p>}
      <ul className="divide-y">
        {defs.map((d) => {
          const check = checks.find((c) => c.checkType === d.type) ?? {
            checkType: d.type,
            result: "PENDING" as CheckResult,
            remarks: null,
            verifiedAt: null,
            verifiedBy: null,
          };
          return (
            <CheckRow
              key={`${d.type}-${check.result}-${check.remarks ?? ""}`}
              applicationId={applicationId}
              check={check}
              editable={editable}
              allowNA={d.allowNotApplicable}
            />
          );
        })}
      </ul>
    </div>
  );
}
