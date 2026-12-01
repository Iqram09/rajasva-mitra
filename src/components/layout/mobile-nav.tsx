"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Menu, X } from "lucide-react";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/brand/brand-mark";
import { SidebarNav } from "./sidebar-nav";
import { SidebarProfile, WorkspaceCard, type ShellUser } from "./app-sidebar";
import { LanguageSwitcher } from "./language-switcher";
import type { NavItem } from "./nav-items";

/** Slide-out navigation for phones and tablets (<1024px). */
export function MobileNav({ items, user }: { items: NavItem[]; user: ShellUser }) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon-lg" className="-ml-1 lg:hidden" aria-label={t("nav.openMenu")} data-testid="mobile-menu">
          <Menu className="size-5" aria-hidden />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" showCloseButton={false} className="bg-sidebar flex w-[288px] max-w-[85vw] flex-col gap-0 border-r p-0">
        <div className="flex h-16 items-center justify-between border-b px-4">
          <SheetTitle asChild>
            <div>
              <BrandLogo name={t("app.name")} nameLocal={t("app.nameLocal")} />
            </div>
          </SheetTitle>
          <SheetClose asChild>
            <Button variant="ghost" size="icon-lg" aria-label={t("common.close")}>
              <X className="size-5" aria-hidden />
            </Button>
          </SheetClose>
        </div>
        <WorkspaceCard className="mx-3 mt-4" />
        <nav aria-label={t("nav.mainNavigation")} className="flex-1 overflow-y-auto px-3 py-4">
          <SidebarNav items={items} onNavigate={close} />
        </nav>
        <div className="space-y-3 border-t p-3">
          <LanguageSwitcher className="w-full" stretch />
          <SidebarProfile user={user} onNavigate={close} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
