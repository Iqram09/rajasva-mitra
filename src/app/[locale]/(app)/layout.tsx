import { cookies } from "next/headers";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { FilePlus2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/brand/brand-mark";
import { AppSidebar, SIDEBAR_COOKIE } from "@/components/layout/app-sidebar";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { LanguageMenu, LanguageSwitcher } from "@/components/layout/language-switcher";
import { MobileNav } from "@/components/layout/mobile-nav";
import { navItemsFor } from "@/components/layout/nav-items";
import { UserMenu } from "@/components/layout/user-menu";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/auth/guards";
import { hasPermission } from "@/lib/auth/permissions";

export default async function AppLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const t = await getTranslations();
  const items = navItemsFor(user.role);
  const displayName = locale !== "en" && user.nameLocal ? user.nameLocal : user.name;
  const shellUser = { name: displayName, role: user.role };
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "collapsed";
  const canCreate = hasPermission(user.role, "application:create");

  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:shadow-(--shadow-raised)"
      >
        {t("app.skipToContent")}
      </a>

      <AppSidebar items={items} user={shellUser} defaultCollapsed={collapsed} />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact, always-visible prototype notice. */}
        <div
          role="note"
          className="border-warning-border/70 bg-warning-soft text-warning-text flex items-center gap-2 border-b px-4 py-1.5 text-xs sm:justify-center"
        >
          <span className="border-warning-border shrink-0 rounded-full border bg-white px-1.5 leading-5 font-semibold">
            {t("app.demoLabel")}
          </span>
          <span className="line-clamp-2 sm:line-clamp-none">{t("app.prototypeBanner")}</span>
        </div>

        <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b bg-white/95 px-3 backdrop-blur-sm supports-backdrop-filter:bg-white/85 sm:gap-3 sm:px-6">
          <MobileNav items={items} user={shellUser} />
          <Link href="/dashboard" className="shrink-0 rounded-lg lg:hidden" aria-label={t("app.name")}>
            <BrandMark className="size-7" />
          </Link>
          <Breadcrumbs />
          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            <LanguageSwitcher className="hidden md:inline-flex" />
            <LanguageMenu className="md:hidden" />
            {canCreate && (
              <Button asChild className="hidden sm:inline-flex">
                <Link href="/applications/new">
                  <FilePlus2 aria-hidden />
                  {t("nav.newApplication")}
                </Link>
              </Button>
            )}
            <span className="bg-border mx-1 hidden h-6 w-px sm:block" aria-hidden />
            <UserMenu name={displayName} role={user.role} email={user.email} />
          </div>
        </header>

        <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
