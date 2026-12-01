"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Building2, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { cn } from "cn";
import { BrandLogo } from "@/components/brand/brand-mark";
import { InitialsAvatar } from "@/components/common/page";
import { Link } from "@/i18n/navigation";
import type { Role } from "@/generated/prisma/enums";
import { SidebarNav } from "./sidebar-nav";
import type { NavItem } from "./nav-items";

export const SIDEBAR_COOKIE = "rm_sidebar";

export interface ShellUser {
  name: string;
  role: Role;
}

/** Office / service the officer is working in. Shown in the sidebar and the mobile menu. */
export function WorkspaceCard({ className }: { className?: string }) {
  const t = useTranslations("app");
  return (
    <div className={cn("flex items-start gap-2.5 rounded-lg border bg-[#f9fafb] px-3 py-2.5", className)}>
      <Building2 className="mt-0.5 size-4 shrink-0 text-[#667085]" aria-hidden />
      <div className="min-w-0 text-xs leading-snug">
        <p className="text-foreground font-medium">{t("service")}</p>
        <p className="text-muted-foreground">{t("office")}</p>
      </div>
    </div>
  );
}

/** Officer identity at the bottom of the navigation (links to settings). */
export function SidebarProfile({ user, collapsed = false, onNavigate }: { user: ShellUser; collapsed?: boolean; onNavigate?: () => void }) {
  const t = useTranslations();
  return (
    <Link
      href="/settings"
      onClick={onNavigate}
      className={cn(
        "flex min-h-12 items-center gap-2.5 rounded-lg px-2 py-2 transition-colors duration-150 hover:bg-[#f2f4f7]",
        collapsed && "justify-center px-0",
      )}
      aria-label={collapsed ? `${user.name} · ${t(`roles.${user.role}`)}` : undefined}
    >
      <InitialsAvatar name={user.name} tone="brand" />
      {!collapsed && (
        <span className="min-w-0 leading-tight">
          <span className="text-foreground block truncate text-sm font-medium">{user.name}</span>
          <span className="text-muted-foreground block truncate text-xs">{t(`roles.${user.role}`)}</span>
        </span>
      )}
    </Link>
  );
}

/** Desktop sidebar (≥1024px). White, 248px, collapsible to an icon rail; the choice is remembered. */
export function AppSidebar({ items, user, defaultCollapsed }: { items: NavItem[]; user: ShellUser; defaultCollapsed: boolean }) {
  const t = useTranslations();
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    try {
      document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
    } catch {
      // Cookies blocked: the toggle still works for this page view.
    }
  }

  return (
    <aside
      className={cn(
        "bg-sidebar sticky top-0 hidden h-dvh shrink-0 flex-col border-r transition-[width] duration-200 ease-out lg:flex",
        collapsed ? "w-[72px]" : "w-[248px]",
      )}
      data-collapsed={collapsed}
    >
      <div className={cn("flex h-16 items-center gap-2 border-b px-4", collapsed && "justify-center px-0")}>
        <Link href="/dashboard" className="min-w-0 rounded-lg" aria-label={t("app.name")}>
          <BrandLogo name={t("app.name")} nameLocal={t("app.nameLocal")} compact={collapsed} />
        </Link>
      </div>

      {!collapsed && <WorkspaceCard className="mx-3 mt-4" />}

      <nav aria-label={t("nav.mainNavigation")} className={cn("flex-1 overflow-y-auto py-4", collapsed ? "px-3" : "px-3")}>
        <SidebarNav items={items} collapsed={collapsed} />
      </nav>

      <div className="border-t p-3">
        <SidebarProfile user={user} collapsed={collapsed} />
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!collapsed}
          aria-label={collapsed ? t("nav.expand") : t("nav.collapse")}
          title={collapsed ? t("nav.expand") : t("nav.collapse")}
          className={cn(
            "text-muted-foreground hover:text-foreground mt-1 flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-xs font-medium transition-colors duration-150 hover:bg-[#f2f4f7]",
            collapsed && "justify-center px-0",
          )}
        >
          {collapsed ? <PanelLeftOpen className="size-4" aria-hidden /> : <PanelLeftClose className="size-4" aria-hidden />}
          {!collapsed && <span>{t("nav.collapse")}</span>}
        </button>
      </div>
    </aside>
  );
}
