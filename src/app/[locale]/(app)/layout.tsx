import { getTranslations, setRequestLocale } from "next-intl/server";
import { FilePlus2, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { MobileNav } from "@/components/layout/mobile-nav";
import { navItemsFor } from "@/components/layout/nav-items";
import { SidebarNav } from "@/components/layout/sidebar-nav";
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

  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2"
      >
        {t("app.skipToContent")}
      </a>

      <aside className="bg-navy sticky top-0 hidden h-dvh w-64 shrink-0 flex-col text-white lg:flex">
        <div className="border-b border-white/10 px-5 py-5">
          <div className="text-lg font-semibold tracking-tight">{t("app.name")}</div>
          <div className="text-xs text-blue-100">{t("app.tagline")}</div>
        </div>
        <nav aria-label={t("nav.mainNavigation")} className="flex-1 overflow-y-auto px-3 py-4">
          <SidebarNav items={items} />
        </nav>
        <div className="border-t border-white/10 px-5 py-4 text-xs text-blue-100">
          <div>{t("app.service")}</div>
          <div>{t("app.office")}</div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div role="note" className="bg-warning-soft text-warning-text flex items-start gap-2 border-b border-amber-200 px-4 py-1.5 text-xs">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>{t("app.prototypeBanner")}</span>
        </div>
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-white/95 px-3 backdrop-blur sm:px-4">
          <MobileNav items={items} />
          <div className="text-navy font-semibold lg:hidden">{t("app.name")}</div>
          <div className="ml-auto flex items-center gap-2">
            {hasPermission(user.role, "application:create") && (
              <Button asChild size="lg" className="hidden sm:inline-flex">
                <Link href="/applications/new">
                  <FilePlus2 aria-hidden />
                  {t("nav.newApplication")}
                </Link>
              </Button>
            )}
            <LanguageSwitcher className="hidden md:flex" />
            <UserMenu name={displayName} role={user.role} email={user.email} />
          </div>
        </header>
        <div className="border-b bg-white px-3 py-2 md:hidden">
          <LanguageSwitcher />
        </div>
        <main id="main" className="mx-auto w-full max-w-[1400px] flex-1 px-3 py-5 sm:px-6 lg:py-6">
          {children}
        </main>
      </div>
    </div>
  );
}
