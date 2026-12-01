"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CheckCircle2, Info, Loader2, Lock, Play, RotateCcw, Send, ShieldCheck, Sparkles, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { requestAIAction, transitionAction } from "@/features/applications/actions";
import { useServerAction } from "@/hooks/use-server-action";
import { MIN_REASON_LENGTH, type WorkflowCommand } from "@/lib/workflow/machine";
import type { ApplicationStatus } from "@/generated/prisma/enums";

export interface CommandView {
  command: WorkflowCommand;
  requiresReason: boolean;
  requiresConfirmation: boolean;
  to: ApplicationStatus;
  blockedBy: "NOT_ASSIGNED" | "CHECKLIST_INCOMPLETE" | null;
}

const ICONS: Record<WorkflowCommand, typeof Send> = {
  START_VERIFICATION: Play,
  FORWARD: Send,
  RETURN: RotateCcw,
  RESUBMIT: RotateCcw,
  APPROVE: CheckCircle2,
  REJECT: XCircle,
};

const VARIANT: Record<WorkflowCommand, "default" | "outline" | "destructive-outline"> = {
  START_VERIFICATION: "default",
  FORWARD: "default",
  RETURN: "outline",
  RESUBMIT: "default",
  APPROVE: "default",
  REJECT: "destructive-outline",
};

/** Maps a command to the AI "draft remarks" purpose. */
const DRAFT_PURPOSE: Partial<Record<WorkflowCommand, "RETURN" | "REJECT" | "APPROVE" | "FORWARD">> = {
  RETURN: "RETURN",
  REJECT: "REJECT",
  APPROVE: "APPROVE",
  FORWARD: "FORWARD",
};

export function ActionPanel({
  applicationId,
  version,
  status,
  commands,
  canDraftWithAI,
}: {
  applicationId: string;
  version: number;
  status: ApplicationStatus;
  commands: CommandView[];
  canDraftWithAI: boolean;
}) {
  const t = useTranslations();
  const { pending, run } = useServerAction();
  const [open, setOpen] = useState<CommandView | null>(null);
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [corrections, setCorrections] = useState({ applicantName: "", address: "", occupation: "", declaredAnnualIncome: "" });
  const [drafting, startDraft] = useTransition();

  const label = (c: CommandView) =>
    c.command === "FORWARD"
      ? t(status === "DOCUMENT_VERIFICATION" ? "command.FORWARD_SECONDARY" : "command.FORWARD_FINAL")
      : t(`command.${c.command}`);

  function openDialog(c: CommandView) {
    setReason("");
    setConfirmed(false);
    setCorrections({ applicantName: "", address: "", occupation: "", declaredAnnualIncome: "" });
    setOpen(c);
  }

  function draft() {
    if (!open) return;
    startDraft(async () => {
      const res = await requestAIAction({
        applicationId,
        task: "DRAFT_REMARKS",
        purpose: DRAFT_PURPOSE[open.command] ?? "RETURN",
        notes: reason,
      });
      if (!res.ok) {
        toast.error(t(`errors.${res.error}`));
        return;
      }
      if (res.data.status !== "SUCCEEDED" || !res.data.draft) {
        toast.error(t("ai.unavailable"));
        return;
      }
      setReason(res.data.draft);
      toast.info(t("actions.draftNote"));
    });
  }

  function submit() {
    if (!open) return;
    const c: Record<string, string | number> = {};
    if (open.command === "RESUBMIT") {
      if (corrections.applicantName.trim()) c.applicantName = corrections.applicantName.trim();
      if (corrections.address.trim()) c.address = corrections.address.trim();
      if (corrections.occupation.trim()) c.occupation = corrections.occupation.trim();
      if (corrections.declaredAnnualIncome.trim()) c.declaredAnnualIncome = Number(corrections.declaredAnnualIncome);
    }
    run(
      () =>
        transitionAction({
          applicationId,
          command: open.command,
          expectedVersion: version,
          reason: reason.trim() || undefined,
          confirmed: open.requiresConfirmation ? confirmed : undefined,
          corrections: Object.keys(c).length ? c : undefined,
        }),
      { success: t("actions.success"), onSuccess: () => setOpen(null) },
    );
  }

  if (commands.length === 0) {
    return (
      <p className="text-muted-foreground flex items-start gap-2 rounded-lg border bg-[#f9fafb] px-3 py-2.5 text-sm">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        {t("actions.noneAvailable")}
      </p>
    );
  }

  const reasonTooShort = !!open?.requiresReason && reason.trim().length < MIN_REASON_LENGTH;
  const needsConfirm = !!open?.requiresConfirmation && !confirmed;

  return (
    <div className="space-y-2.5" data-testid="action-panel">
      {commands.map((c) => {
        const Icon = ICONS[c.command];
        return (
          <div key={c.command}>
            <Button
              variant={VARIANT[c.command]}
              size="lg"
              className="h-11 w-full justify-start text-[15px]"
              disabled={c.blockedBy !== null || pending}
              onClick={() => openDialog(c)}
              data-testid={`cmd-${c.command}`}
            >
              {c.blockedBy ? <Lock aria-hidden /> : <Icon aria-hidden />}
              {label(c)}
            </Button>
            {c.blockedBy && (
              <p className="text-muted-foreground mt-1.5 flex items-start gap-1.5 text-xs">
                <Info className="mt-px size-3.5 shrink-0" aria-hidden />
                {c.blockedBy === "NOT_ASSIGNED" ? t("actions.notAssigned") : t("actions.checklistIncomplete")}
              </p>
            )}
          </div>
        );
      })}

      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg" closeLabel={t("common.close")}>
          {open && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
              className="space-y-4"
            >
              <DialogHeader>
                <DialogTitle>{open.command === "APPROVE" ? t("actions.confirmApproveTitle") : label(open)}</DialogTitle>
                <DialogDescription>{t(`commandHelp.${open.command}`)}</DialogDescription>
              </DialogHeader>

              {open.command === "RESUBMIT" && (
                <fieldset className="space-y-3 rounded-lg border bg-[#f9fafb] p-4">
                  <legend className="px-1 text-sm font-medium">{t("actions.corrections")}</legend>
                  {(
                    [
                      ["applicantName", "actions.correctedName", "text"],
                      ["address", "actions.correctedAddress", "text"],
                      ["occupation", "actions.correctedOccupation", "text"],
                      ["declaredAnnualIncome", "actions.correctedIncome", "number"],
                    ] as const
                  ).map(([key, msg, type]) => (
                    <div key={key} className="space-y-1">
                      <Label htmlFor={`corr-${key}`} className="text-xs">
                        {t(msg)} <span className="text-muted-foreground">({t("common.optional")})</span>
                      </Label>
                      <Input
                        id={`corr-${key}`}
                        type={type}
                        inputMode={type === "number" ? "numeric" : undefined}
                        min={type === "number" ? 0 : undefined}
                        value={corrections[key]}
                        onChange={(e) => setCorrections((s) => ({ ...s, [key]: e.target.value }))}
                      />
                    </div>
                  ))}
                </fieldset>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="action-reason">
                    {open.requiresReason ? t("actions.reasonRequired") : `${t("actions.reason")} (${t("common.optional")})`}
                  </Label>
                  {canDraftWithAI && DRAFT_PURPOSE[open.command] && (
                    <Button type="button" variant="outline" size="sm" onClick={draft} disabled={drafting} data-testid="draft-ai">
                      {drafting ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}
                      {drafting ? t("actions.drafting") : t("actions.draftWithAI")}
                    </Button>
                  )}
                </div>
                <Textarea
                  id="action-reason"
                  rows={6}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={t("actions.reasonPlaceholder")}
                  aria-invalid={reasonTooShort && reason.length > 0}
                  aria-describedby="reason-help"
                  data-testid="action-reason"
                />
                {open.requiresReason && (
                  <p id="reason-help" className="text-muted-foreground text-xs">
                    {t("validation.reasonTooShort")}
                  </p>
                )}
              </div>

              {open.requiresConfirmation && (
                <div className="border-info-border bg-info-soft space-y-2 rounded-lg border p-4 text-sm">
                  <p>{t("actions.confirmApproveText")}</p>
                  <label className="flex min-h-11 items-start gap-2.5">
                    <Checkbox
                      checked={confirmed}
                      onCheckedChange={(v) => setConfirmed(v === true)}
                      className="mt-0.5"
                      data-testid="confirm-approve"
                    />
                    <span className="font-medium">{t("actions.confirmApproveCheckbox")}</span>
                  </label>
                </div>
              )}

              <p className="text-muted-foreground flex items-start gap-1.5 text-xs">
                <ShieldCheck className="mt-px size-3.5 shrink-0" aria-hidden />
                {t("app.aiDisclaimer")}
              </p>

              <DialogFooter className="gap-2">
                <Button type="button" variant="ghost" size="lg" onClick={() => setOpen(null)}>
                  {t("common.cancel")}
                </Button>
                <Button
                  type="submit"
                  size="lg"
                  variant={open.command === "REJECT" ? "destructive" : "default"}
                  disabled={pending || reasonTooShort || needsConfirm}
                  data-testid="action-submit"
                >
                  {pending && <Loader2 className="animate-spin" aria-hidden />}
                  {label(open)}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
