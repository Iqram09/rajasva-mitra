import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Check, FileCheck2, History, ShieldCheck, Sparkles, Workflow } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-mark";
import { LoginForm } from "@/components/auth/login-form";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { redirect } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/lib/demo-accounts";

export async function generateMetadata({ params }: PageProps<"/[locale]/login">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "login" });
  return { title: t("title") };
}

/** Minimal, data-free illustration of a case moving through the three officer stages. */
async function WorkflowIllustration() {
  const t = await getTranslations("stepper");
  const steps = [
    { label: t("received"), state: "done" },
    { label: t("verification"), state: "done" },
    { label: t("review"), state: "current" },
    { label: t("decision"), state: "upcoming" },
  ] as const;
  return (
    <div className="relative mx-auto w-full max-w-sm" aria-hidden>
      <div className="absolute -top-4 -right-4 h-full w-full rounded-2xl border border-white/10 bg-white/[0.04]" />
      <div className="relative rounded-2xl border border-white/15 bg-white/[0.07] p-5 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-lg bg-white/10">
            <FileCheck2 className="size-5 text-blue-100" />
          </span>
          <div className="space-y-1.5">
            <div className="h-2.5 w-32 rounded-full bg-white/40" />
            <div className="h-2 w-20 rounded-full bg-white/20" />
          </div>
        </div>
        <ol className="mt-5 space-y-3">
          {steps.map((s) => (
            <li key={s.label} className="flex items-center gap-3 text-sm">
              <span
                className={
                  s.state === "done"
                    ? "flex size-6 items-center justify-center rounded-full bg-[#22c55e]/90 text-white"
                    : s.state === "current"
                      ? "flex size-6 items-center justify-center rounded-full border-2 border-[#60a5fa] bg-[#2563eb]/30"
                      : "flex size-6 items-center justify-center rounded-full border-2 border-white/25"
                }
              >
                {s.state === "done" && <Check className="size-3.5" strokeWidth={3} />}
                {s.state === "current" && <span className="size-2 rounded-full bg-[#93c5fd]" />}
              </span>
              <span className={s.state === "upcoming" ? "text-white/55" : "text-white"}>{s.label}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

export default async function LoginPage({ params }: PageProps<"/[locale]/login">) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (await getCurrentUser()) redirect({ href: "/dashboard", locale });
  const t = await getTranslations();
  const showDemo = process.env.DEMO_MODE !== "false";
  const benefits = [
    { key: "workflow", Icon: Workflow },
    { key: "evidence", Icon: Sparkles },
    { key: "audit", Icon: History },
  ] as const;

  return (
    <div className="bg-background flex min-h-dvh flex-col lg:flex-row">
      {/* Brand panel (desktop) */}
      <aside className="bg-navy relative hidden overflow-hidden text-white lg:flex lg:w-[46%] lg:flex-col lg:justify-between lg:px-12 lg:py-10 xl:px-16">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: "radial-gradient(circle at 1px 1px, #fff 1px, transparent 0)", backgroundSize: "24px 24px" }}
          aria-hidden
        />
        <BrandLogo name={t("app.name")} nameLocal={t("app.nameLocal")} inverted className="relative" />
        <div className="relative space-y-10">
          <div className="max-w-md">
            <h2 className="text-[32px] leading-tight font-semibold [&:lang(en)]:tracking-tight">{t("login.heroTitle")}</h2>
            <p className="mt-3 text-base text-blue-100">{t("app.tagline")}</p>
          </div>
          <ul className="max-w-md space-y-5">
            {benefits.map(({ key, Icon }) => (
              <li key={key} className="flex gap-3.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/10" aria-hidden>
                  <Icon className="size-[18px] text-blue-100" />
                </span>
                <span>
                  <span className="block text-sm font-semibold">{t(`login.benefits.${key}.title`)}</span>
                  <span className="mt-0.5 block text-sm text-blue-100/90">{t(`login.benefits.${key}.text`)}</span>
                </span>
              </li>
            ))}
          </ul>
          <WorkflowIllustration />
        </div>
        <div className="relative space-y-1 text-xs text-blue-100/90">
          <p className="font-medium text-white">
            {t("app.service")} · {t("app.office")}
          </p>
          <p className="flex items-start gap-1.5">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {t("app.aiDisclaimer")}
          </p>
        </div>
      </aside>

      {/* Sign-in panel */}
      <div className="flex flex-1 flex-col">
        <div className="flex items-center justify-between gap-3 px-4 pt-4 sm:px-8 sm:pt-6">
          <BrandLogo name={t("app.name")} nameLocal={t("app.nameLocal")} className="lg:invisible" />
          <Suspense>
            <LanguageSwitcher persist={false} />
          </Suspense>
        </div>
        <main className="flex flex-1 items-start justify-center px-4 py-8 sm:px-8 lg:items-center">
          <div className="w-full max-w-[440px]">
            <p
              role="note"
              className="border-warning-border bg-warning-soft text-warning-text mb-6 flex items-start gap-2 rounded-lg border px-3 py-2 text-xs"
            >
              <span className="border-warning-border shrink-0 rounded-full border bg-white px-1.5 leading-5 font-semibold">
                {t("app.demoLabel")}
              </span>
              <span>{t("app.prototypeBanner")}</span>
            </p>
            <h1 className="text-foreground text-[28px] leading-tight font-semibold [&:lang(en)]:tracking-tight">{t("login.title")}</h1>
            <p className="text-muted-foreground mt-1.5 mb-7 text-sm">{t("login.subtitle")}</p>
            <LoginForm demoAccounts={showDemo ? DEMO_ACCOUNTS : null} demoPassword={showDemo ? DEMO_PASSWORD : null} />
            <p className="text-muted-foreground mt-8 flex items-start gap-1.5 text-xs lg:hidden">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {t("app.aiDisclaimer")}
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
