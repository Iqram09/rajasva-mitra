"use client";

import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Save } from "lucide-react";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "@/i18n/navigation";
import { createApplicationAction } from "@/features/applications/actions";
import { useServerAction } from "@/hooks/use-server-action";
import { CreateApplicationSchema, LOCALITIES } from "@/lib/validation/schemas";

type Values = z.input<typeof CreateApplicationSchema>;

export function NewApplicationForm({ defaultIncomeYear }: { defaultIncomeYear: string }) {
  const t = useTranslations();
  const router = useRouter();
  const { pending, run } = useServerAction();
  const form = useForm<Values>({
    resolver: zodResolver(CreateApplicationSchema),
    defaultValues: { incomeYear: defaultIncomeYear, householdSize: 1 },
  });
  const { errors } = form.formState;

  const err = (name: keyof Values) => {
    const m = errors[name]?.message;
    return m ? (
      <p className="text-danger text-sm" id={`${name}-error`}>
        {t(`validation.${m}`)}
      </p>
    ) : null;
  };
  const field = (name: keyof Values, type: string = "text", extra: Record<string, unknown> = {}) => (
    <div className="space-y-1">
      <Label htmlFor={name}>{t(`newApplication.${name}`)}</Label>
      <Input
        id={name}
        type={type}
        aria-invalid={!!errors[name]}
        aria-describedby={errors[name] ? `${name}-error` : undefined}
        {...form.register(name)}
        {...extra}
      />
      {err(name)}
    </div>
  );

  return (
    <form
      noValidate
      className="card grid gap-x-5 gap-y-4 p-5 sm:grid-cols-2 sm:p-6"
      onSubmit={form.handleSubmit((values) =>
        run(() => createApplicationAction(values), {
          success: t("newApplication.created"),
          onSuccess: (d) => router.push(`/applications/${d.id}`),
          onError: (r) => {
            for (const [k, msgs] of Object.entries(r.fieldErrors ?? {})) form.setError(k as keyof Values, { message: msgs[0] });
          },
        }),
      )}
    >
      <h2 className="text-foreground border-b pb-2 text-base font-semibold sm:col-span-2">{t("detail.applicant")}</h2>
      {field("applicantName", "text", { autoComplete: "off" })}
      {field("applicantNameLocal", "text", { lang: "hi" })}
      {field("guardianName")}
      {field("occupation")}
      {field("mobile", "tel", { inputMode: "numeric", maxLength: 10 })}
      {field("householdSize", "number", { min: 1, max: 30 })}
      <h2 className="text-foreground mt-2 border-b pb-2 text-base font-semibold sm:col-span-2">{t("detail.address")}</h2>
      <div className="space-y-1 sm:col-span-2">
        <Label htmlFor="address">{t("newApplication.address")}</Label>
        <Textarea id="address" rows={2} aria-invalid={!!errors.address} {...form.register("address")} />
        {err("address")}
      </div>
      <div className="space-y-1">
        <Label htmlFor="locality">{t("newApplication.locality")}</Label>
        <select id="locality" className="select-native" aria-invalid={!!errors.locality} {...form.register("locality")} defaultValue="">
          <option value="" disabled>
            {t("newApplication.selectLocality")}
          </option>
          {LOCALITIES.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
        {err("locality")}
      </div>
      {field("pincode", "text", { inputMode: "numeric", maxLength: 6 })}
      <h2 className="text-foreground mt-2 border-b pb-2 text-base font-semibold sm:col-span-2">{t("app.service")}</h2>
      <div className="space-y-1 sm:col-span-2">
        <Label htmlFor="purpose">{t("newApplication.purpose")}</Label>
        <Input id="purpose" aria-invalid={!!errors.purpose} {...form.register("purpose")} />
        {err("purpose")}
      </div>
      {field("incomeYear")}
      {field("declaredAnnualIncome", "number", { min: 0, inputMode: "numeric" })}
      {field("feeReceiptNumber")}
      <div className="flex items-end border-t pt-4 sm:col-span-2">
        <Button type="submit" size="lg" className="h-11" disabled={pending} data-testid="create-application">
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
          {t("newApplication.submit")}
        </Button>
      </div>
    </form>
  );
}
