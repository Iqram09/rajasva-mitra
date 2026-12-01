"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Menu, X } from "lucide-react";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { SidebarNav } from "./sidebar-nav";
import type { NavItem } from "./nav-items";

export function MobileNav({ items }: { items: NavItem[] }) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon-lg" className="lg:hidden" aria-label={t("nav.openMenu")} data-testid="mobile-menu">
          <Menu className="size-5" aria-hidden />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" showCloseButton={false} className="bg-navy w-72 border-0 p-0 text-white">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
          <SheetTitle className="text-base font-semibold text-white">{t("app.name")}</SheetTitle>
          <SheetClose asChild>
            <Button variant="ghost" size="icon-lg" className="text-white hover:bg-white/10 hover:text-white" aria-label={t("common.close")}>
              <X className="size-5" aria-hidden />
            </Button>
          </SheetClose>
        </div>
        <nav aria-label={t("nav.mainNavigation")} className="px-3 py-3">
          <SidebarNav items={items} onNavigate={() => setOpen(false)} />
        </nav>
      </SheetContent>
    </Sheet>
  );
}
