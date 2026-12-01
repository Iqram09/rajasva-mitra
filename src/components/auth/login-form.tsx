"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, ClipboardList, Eye, EyeOff, Gavel, Loader2, LogIn, Scale, UserCog } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { loginAction } from "@/features/auth/actions";
import { LoginSchema } from "@/lib/validation/schemas";
import type { DemoAccount } from "@/lib/demo-accounts";
import type { Role } from "@/generated/prisma/enums";
import type { z } from "zod";

type Values = z.input<typeof LoginSchema>;

/** Hydration flag: false in the server HTML and during hydration, true once React runs in the browser. */
const noopSubscribe = () => () => {};

const ROLE_ICON: Record<Role, typeof Gavel> = {
  CLERK: ClipboardList,
  REVIEWER: Scale,
  APPROVING_OFFICER: Gavel,
  ADMIN: UserCog,
};

export function LoginForm({ demoAccounts, demoPassword }: { demoAccounts: readonly DemoAccount[] | null; demoPassword: string | null }) {
  const t = useTranslations();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [showPassword, setShowPassword] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  // Until React has hydrated, a click would submit the form natively. Keep the button
  // disabled until then (and the form posts, never GETs), so credentials can never end up in a URL.
  const ready = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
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
    <div className="space-y-7">
      <form method="post" onSubmit={onSubmit} noValidate className="space-y-4" aria-describedby={error ? "login-error" : undefined}>
        <div className="space-y-1.5">
          <Label htmlFor="email">{t("login.email")}</Label>
          <Input
            id="email"
            type="email"
            autoComplete="username"
            inputMode="email"
            className="h-11"
            aria-invalid={!!errors.email}
            {...form.register("email")}
          />
          {errors.email?.message && <p className="text-danger text-sm">{t(`validation.${errors.email.message}`)}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">{t("login.password")}</Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              className="h-11 pr-12"
              aria-invalid={!!errors.password}
              {...form.register("password")}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-pressed={showPassword}
              aria-label={showPassword ? t("login.hidePassword") : t("login.showPassword")}
              title={showPassword ? t("login.hidePassword") : t("login.showPassword")}
              className="text-muted-foreground hover:text-foreground absolute top-1/2 right-1 flex size-10 -translate-y-1/2 items-center justify-center rounded-md transition-colors"
            >
              {showPassword ? <EyeOff className="size-[18px]" aria-hidden /> : <Eye className="size-[18px]" aria-hidden />}
            </button>
          </div>
          {errors.password?.message && <p className="text-danger text-sm">{t(`validation.${errors.password.message}`)}</p>}
        </div>
        {error && (
          <p
            id="login-error"
            role="alert"
            className="border-danger-border bg-danger-soft text-danger rounded-lg border px-3 py-2.5 text-sm"
          >
            {error}
          </p>
        )}
        <Button type="submit" className="h-11 w-full text-[15px]" disabled={pending || !ready} data-testid="login-submit">
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <LogIn aria-hidden />}
          {pending ? t("login.submitting") : t("login.submit")}
        </Button>
      </form>

      {demoAccounts && demoPassword && (
        <section aria-labelledby="demo-title" className="rounded-xl border bg-white p-4 shadow-(--shadow-card)">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="demo-title" className="text-foreground text-sm font-semibold">
              {t("login.demoTitle")}
            </h2>
            <p className="text-muted-foreground font-mono text-xs">{t("login.demoPassword", { password: demoPassword })}</p>
          </div>
          <p className="text-muted-foreground mt-1 text-xs">{t("login.demoHint")}</p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {demoAccounts.map((a) => {
              const Icon = ROLE_ICON[a.role];
              const isSelected = selected === a.key;
              return (
                <li key={a.key}>
                  <button
                    type="button"
                    data-testid={`demo-${a.key}`}
                    aria-pressed={isSelected}
                    onClick={() => {
                      form.setValue("email", a.email, { shouldValidate: false });
                      form.setValue("password", demoPassword, { shouldValidate: false });
                      setSelected(a.key);
                    }}
                    className={cn(
                      "flex min-h-14 w-full items-start gap-2.5 rounded-lg border bg-white px-3 py-2.5 text-left transition-[border-color,background-color] duration-150",
                      isSelected ? "border-brand bg-brand-soft" : "hover:border-[#98a2b3] hover:bg-[#f9fafb]",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md",
                        isSelected ? "bg-brand text-white" : "text-navy bg-[#eef2f7]",
                      )}
                      aria-hidden
                    >
                      {isSelected ? <Check className="size-4" /> : <Icon className="size-4" />}
                    </span>
                    <span className="min-w-0">
                      <span className="text-foreground block text-sm font-medium">{t(`roles.${a.role}`)}</span>
                      <span className="text-muted-foreground block text-xs leading-snug">{t(`login.roleHint.${a.role}`)}</span>
                      <span className="text-muted-foreground mt-0.5 block font-mono text-[11px] break-all">{a.email}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
