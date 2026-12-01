import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ShieldCheck } from "lucide-react";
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

export default async function LoginPage({ params }: PageProps<"/[locale]/login">) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (await getCurrentUser()) redirect({ href: "/dashboard", locale });
  const t = await getTranslations();
  const showDemo = process.env.DEMO_MODE !== "false";

  return (
    <div className="flex min-h-dvh flex-col">
      <div role="note" className="bg-warning-soft text-warning-text border-b border-amber-200 px-4 py-2 text-center text-xs">
        {t("app.prototypeBanner")}
      </div>
      <div className="flex flex-1 flex-col lg:flex-row">
        <section className="bg-navy flex flex-col justify-between px-6 py-8 text-white lg:w-[44%] lg:px-12 lg:py-12">
          <div>
            <div className="text-3xl font-semibold tracking-tight lg:text-4xl">{t("app.name")}</div>
            <div className="mt-1 text-blue-100">{t("app.tagline")}</div>
          </div>
          <div className="mt-8 hidden space-y-3 text-sm text-blue-100 lg:block">
            <p className="text-base font-medium text-white">{t("app.service")}</p>
            <p>{t("app.office")}</p>
            <p className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
              {t("app.aiDisclaimer")}
            </p>
          </div>
        </section>
        <main className="flex flex-1 items-start justify-center px-4 py-8 lg:items-center">
          <div className="w-full max-w-md">
            <div className="mb-6 flex justify-end">
              <Suspense>
                <LanguageSwitcher persist={false} />
              </Suspense>
            </div>
            <h1 className="text-navy text-2xl font-semibold">{t("login.title")}</h1>
            <p className="text-muted-foreground mt-1 mb-6 text-sm">{t("login.subtitle")}</p>
            <LoginForm demoAccounts={showDemo ? DEMO_ACCOUNTS : null} demoPassword={showDemo ? DEMO_PASSWORD : null} />
          </div>
        </main>
      </div>
    </div>
  );
}
