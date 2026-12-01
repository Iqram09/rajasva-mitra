"use client";

import { useTranslations } from "next-intl";
import { BarChart3, ClipboardList, FileStack, History, LayoutDashboard, Settings } from "lucide-react";
import { cn } from "cn";
import { Link, usePathname } from "@/i18n/navigation";
import type { NavItem, NavKey } from "./nav-items";

const ICONS: Record<NavKey, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  tasks: ClipboardList,
  applications: FileStack,
  history: History,
  analytics: BarChart3,
  settings: Settings,
};

export function SidebarNav({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  return (
    <ul className="flex flex-col gap-1">
      {items.map((item) => {
        const Icon = ICONS[item.key];
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <li key={item.key}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors",
                active ? "bg-white/15 text-white" : "text-blue-100 hover:bg-white/10 hover:text-white",
              )}
            >
              <Icon className="size-4.5 shrink-0" aria-hidden />
              {t(item.key)}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
