"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { AlertTriangle, CheckCircle2, CircleSlash, Loader2, Plus, Trash2, Info } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addIncomeEntryAction, removeIncomeEntryAction } from "@/features/applications/actions";
import { useServerAction } from "@/hooks/use-server-action";
import { formatINR } from "@/lib/format";
import type { IncomeAssessment } from "@/lib/income";
import type { EntryOrigin, IncomePeriod, IncomeSource } from "@/generated/prisma/enums";

export interface IncomeEntryView {
  id: string;
  source: IncomeSource;
  description: string;
  period: IncomePeriod;
  amount: number;
  financialYear: string;
  origin: EntryOrigin;
  document: { title: string } | null;
  createdBy: { name: string };
}

const SOURCES: IncomeSource[] = ["SALARY", "BUSINESS", "AGRICULTURE", "PENSION", "RENTAL", "OTHER"];
const selectCls = "select-native";

const STATUS_STYLE = {
  NO_EVIDENCE: { cls: "border-border bg-[#f9fafb] text-[#344054]", Icon: CircleSlash },
  MATCH: { cls: "border-success-border bg-success-soft text-success", Icon: CheckCircle2 },
  WITHIN_TOLERANCE: { cls: "border-success-border bg-success-soft text-success", Icon: Info },
  DISCREPANCY: { cls: "border-danger-border bg-danger-soft text-danger", Icon: AlertTriangle },
} as const;

export function IncomeLedger({
  applicationId,
  incomeYear,
  entries,
  assessment,
  documents,
  canEdit,
}: {
  applicationId: string;
  incomeYear: string;
  entries: IncomeEntryView[];
  assessment: IncomeAssessment;
  documents: { id: string; title: string }[];
  canEdit: boolean;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const { pending, run } = useServerAction();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    source: "SALARY" as IncomeSource,
    description: "",
    period: "ANNUAL" as IncomePeriod,
    amountRupees: "",
    financialYear: incomeYear,
    documentId: "",
  });
  const { cls, Icon } = STATUS_STYLE[assessment.status];

  return (
    <div className="space-y-3" data-testid="income-ledger">
      <p className="text-muted-foreground text-xs">{t("income.subtitle")}</p>
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-lg border bg-[#f9fafb] px-3 py-2.5">
          <dt className="text-muted-foreground text-xs">{t("income.declared")}</dt>
          <dd className="text-lg font-semibold tabular-nums">{formatINR(locale, assessment.declaredAnnual)}</dd>
        </div>
        <div className="rounded-lg border bg-[#f9fafb] px-3 py-2.5">
          <dt className="text-muted-foreground text-xs">{t("income.supported")}</dt>
          <dd className="text-lg font-semibold tabular-nums" data-testid="supported-income">
            {formatINR(locale, assessment.supportedAnnual)}
          </dd>
        </div>
        <div className="rounded-lg border bg-[#f9fafb] px-3 py-2.5">
          <dt className="text-muted-foreground text-xs">{t("income.difference")}</dt>
          <dd className="text-lg font-semibold tabular-nums">
            {assessment.difference > 0 ? "+" : assessment.difference < 0 ? "−" : ""}
            {formatINR(locale, Math.abs(assessment.difference))}
            {assessment.differenceBasisPoints !== null && assessment.difference !== 0 && (
              <span className="text-muted-foreground ml-1 text-sm font-normal">
                ({(assessment.differenceBasisPoints / 100).toFixed(1)}%)
              </span>
            )}
          </dd>
        </div>
      </dl>
      <p className={cn("flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium", cls)} data-testid="income-status">
        <Icon className="size-4" aria-hidden />
        {t(`income.status.${assessment.status}`)}
      </p>

      {entries.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed px-4 py-5 text-center text-sm">{t("income.empty")}</p>
      ) : (
        <ul className="divide-y rounded-xl border bg-white">
          {entries.map((e) => {
            const line = assessment.lines.find((l) => l.entryId === e.id);
            return (
              <li key={e.id} className="flex flex-wrap items-start gap-3 px-4 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {t(`incomeSource.${e.source}`)} — {e.description}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {formatINR(locale, e.amount)} · {t(`incomePeriod.${e.period}`)} · {e.financialYear}
                    {e.document && <> · {e.document.title}</>}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {t(`entryOrigin.${e.origin}`)} · {e.createdBy.name}
                  </p>
                  {line && line.flags.length > 0 && (
                    <ul className="mt-1 flex flex-wrap gap-1">
                      {line.flags.map((f) => (
                        <li
                          key={f}
                          className="border-warning-border bg-warning-soft text-warning-text rounded-full border px-2 text-xs leading-5 font-medium"
                        >
                          {t(`income.flags.${f}`)}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="text-right">
                  <p className="font-semibold tabular-nums">{line ? formatINR(locale, line.annualAmount) : "—"}</p>
                  <p className={cn("text-xs", line?.counted ? "text-success" : "text-muted-foreground")}>
                    {line?.counted ? t("income.counted") : t("income.notCounted")}
                  </p>
                  {canEdit && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-danger mt-1"
                      disabled={pending}
                      onClick={() => {
                        if (window.confirm(t("income.removeConfirm"))) run(() => removeIncomeEntryAction({ entryId: e.id, applicationId }));
                      }}
                      aria-label={`${t("common.remove")}: ${e.description}`}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {canEdit && (
        <div>
          {!open ? (
            <Button variant="outline" size="lg" onClick={() => setOpen(true)} data-testid="add-income">
              <Plus aria-hidden /> {t("income.add")}
            </Button>
          ) : (
            <form
              className="grid gap-3 rounded-xl border bg-[#f9fafb] p-4 sm:grid-cols-2"
              onSubmit={(ev) => {
                ev.preventDefault();
                run(
                  () =>
                    addIncomeEntryAction({
                      applicationId,
                      source: form.source,
                      description: form.description,
                      period: form.period,
                      amountRupees: Number(form.amountRupees),
                      financialYear: form.financialYear,
                      documentId: form.documentId || null,
                    }),
                  {
                    onSuccess: () => {
                      setOpen(false);
                      setForm((f) => ({ ...f, description: "", amountRupees: "" }));
                    },
                  },
                );
              }}
            >
              <div className="space-y-1">
                <Label htmlFor="inc-source">{t("income.source")}</Label>
                <select
                  id="inc-source"
                  className={selectCls}
                  value={form.source}
                  onChange={(e) => setForm({ ...form, source: e.target.value as IncomeSource })}
                >
                  {SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {t(`incomeSource.${s}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="inc-period">{t("income.period")}</Label>
                <select
                  id="inc-period"
                  className={selectCls}
                  value={form.period}
                  onChange={(e) => setForm({ ...form, period: e.target.value as IncomePeriod })}
                >
                  <option value="ANNUAL">{t("incomePeriod.ANNUAL")}</option>
                  <option value="MONTHLY">{t("incomePeriod.MONTHLY")}</option>
                </select>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="inc-desc">{t("income.description")}</Label>
                <Input
                  id="inc-desc"
                  required
                  maxLength={200}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="h-10"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="inc-amount">{t("income.amount")}</Label>
                <Input
                  id="inc-amount"
                  required
                  type="number"
                  min={1}
                  step={1}
                  inputMode="numeric"
                  value={form.amountRupees}
                  onChange={(e) => setForm({ ...form, amountRupees: e.target.value })}
                  className="h-10"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="inc-fy">{t("income.financialYear")}</Label>
                <Input
                  id="inc-fy"
                  required
                  pattern="\d{4}-\d{2}"
                  value={form.financialYear}
                  onChange={(e) => setForm({ ...form, financialYear: e.target.value })}
                  className="h-10"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="inc-doc">{t("income.linkedDocument")}</Label>
                <select
                  id="inc-doc"
                  className={selectCls}
                  value={form.documentId}
                  onChange={(e) => setForm({ ...form, documentId: e.target.value })}
                >
                  <option value="">{t("income.none")}</option>
                  {documents.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2 sm:col-span-2">
                <Button type="submit" size="lg" disabled={pending}>
                  {pending && <Loader2 className="animate-spin" aria-hidden />}
                  {t("common.add")}
                </Button>
                <Button type="button" variant="ghost" size="lg" onClick={() => setOpen(false)}>
                  {t("common.cancel")}
                </Button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
