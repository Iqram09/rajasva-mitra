"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { loginAction } from "@/features/auth/actions";
import { LoginSchema } from "@/lib/validation/schemas";
import type { DemoAccount } from "@/lib/demo-accounts";
import type { z } from "zod";

type Values = z.input<typeof LoginSchema>;

export function LoginForm({ demoAccounts, demoPassword }: { demoAccounts: readonly DemoAccount[] | null; demoPassword: string | null }) {
  const t = useTranslations();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const form = useForm<Values>({ resolver: zodResolver(LoginSchema), defaultValues: { email: "", password: "" } });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setError(null);
    startTransition(async () => {
      const res = await loginAction(values);
      if (!res.ok) {
        setError(t(`errors.${res.error}`));
        return;
      }
      router.replace("/dashboard");
      router.refresh();
    });
  });

  return (
    <div className="space-y-6">
      <form onSubmit={onSubmit} noValidate className="space-y-4" aria-describedby={error ? "login-error" : undefined}>
        <div className="space-y-1.5">
          <Label htmlFor="email">{t("login.email")}</Label>
          <Input
            id="email"
            type="email"
            autoComplete="username"
            className="h-11"
            aria-invalid={!!errors.email}
            {...form.register("email")}
          />
          {errors.email?.message && <p className="text-danger text-sm">{t(`validation.${errors.email.message}`)}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">{t("login.password")}</Label>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            className="h-11"
            aria-invalid={!!errors.password}
            {...form.register("password")}
          />
          {errors.password?.message && <p className="text-danger text-sm">{t(`validation.${errors.password.message}`)}</p>}
        </div>
        {error && (
          <p id="login-error" role="alert" className="bg-danger-soft text-danger rounded-md border border-red-200 px-3 py-2 text-sm">
            {error}
          </p>
        )}
        <Button type="submit" className="h-11 w-full text-base" disabled={pending} data-testid="login-submit">
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <LogIn aria-hidden />}
          {pending ? t("login.submitting") : t("login.submit")}
        </Button>
      </form>

      {demoAccounts && demoPassword && (
        <section aria-labelledby="demo-title" className="bg-muted/40 rounded-lg border p-4">
          <h2 id="demo-title" className="text-sm font-semibold">
            {t("login.demoTitle")}
          </h2>
          <p className="text-muted-foreground mt-1 text-xs">{t("login.demoHint")}</p>
          <p className="mt-1 font-mono text-xs">{t("login.demoPassword", { password: demoPassword })}</p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {demoAccounts.map((a) => (
              <li key={a.key}>
                <button
                  type="button"
                  data-testid={`demo-${a.key}`}
                  onClick={() => {
                    form.setValue("email", a.email);
                    form.setValue("password", demoPassword);
                  }}
                  className="hover:border-brand focus-visible:border-brand flex min-h-11 w-full flex-col items-start rounded-md border bg-white px-3 py-2 text-left text-sm"
                >
                  <span className="font-medium">{t(`roles.${a.role}`)}</span>
                  <span className="text-muted-foreground text-xs">{a.email}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
