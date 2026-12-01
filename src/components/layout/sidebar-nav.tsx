"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import { BarChart3, ClipboardList, FileStack, History, LayoutDashboard, Settings } from "lucide-react";
import { cn } from "cn";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Link, usePathname } from "@/i18n/navigation";
import { NAV_GROUPS, type NavItem, type NavKey } from "./nav-items";

const ICONS: Record<NavKey, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  tasks: ClipboardList,
  applications: FileStack,
  history: History,
  analytics: BarChart3,
  settings: Settings,
};

/** True when `href` is the current section (detail and "new" pages belong to their list). */
export function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Grouped navigation. In the collapsed desktop rail, labels become tooltips but stay in
 * the accessibility tree (sr-only), so screen readers always hear the page name.
 */
export function SidebarNav({ items, collapsed = false, onNavigate }: { items: NavItem[]; collapsed?: boolean; onNavigate?: () => void }) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const uid = useId();

  return (
    <TooltipProvider delayDuration={150}>
      <div className="flex flex-col gap-5">
        {NAV_GROUPS.map((group) => {
          const groupItems = items.filter((i) => i.group === group);
          if (groupItems.length === 0) return null;
          return (
            <div key={group} role="group" aria-labelledby={`${uid}-${group}`}>
              <p
                id={`${uid}-${group}`}
                className={cn(
                  "text-muted-foreground mb-1.5 px-3 text-[11px] font-semibold [&:lang(en)]:tracking-wider [&:lang(en)]:uppercase",
                  collapsed && "sr-only",
                )}
              >
                {t(`groups.${group}`)}
              </p>
              <ul className="flex flex-col gap-0.5">
                {groupItems.map((item) => {
                  const Icon = ICONS[item.key];
                  const active = isActivePath(pathname, item.href);
                  const link = (
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors duration-150",
                        active ? "bg-brand-soft text-[#1d4ed8]" : "text-[#344054] hover:bg-[#f2f4f7] hover:text-[#101828]",
                        collapsed && "justify-center px-0",
                      )}
                    >
                      {active && <span className="bg-brand absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full" aria-hidden />}
                      <Icon
                        className={cn("size-[18px] shrink-0", active ? "text-brand" : "text-[#667085] group-hover:text-[#344054]")}
                        aria-hidden
                      />
                      <span className={cn("truncate", collapsed && "sr-only")}>{t(item.key)}</span>
                    </Link>
                  );
                  return (
                    <li key={item.key}>
                      {collapsed ? (
                        <Tooltip>
                          <TooltipTrigger asChild>{link}</TooltipTrigger>
                          <TooltipContent side="right" sideOffset={8}>
                            {t(item.key)}
                          </TooltipContent>
                        </Tooltip>
                      ) : (
                        link
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </TooltipProvider>
  );
}
