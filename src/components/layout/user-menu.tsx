"use client";

import { useTranslations } from "next-intl";
import { ChevronDown, LogOut, Settings } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InitialsAvatar } from "@/components/common/page";
import { Link } from "@/i18n/navigation";
import { logoutAction } from "@/features/auth/actions";
import type { Role } from "@/generated/prisma/enums";

export function UserMenu({ name, role, email }: { name: string; role: Role; email: string }) {
  const t = useTranslations();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex min-h-10 items-center gap-2.5 rounded-lg py-1 pr-1.5 pl-1 text-left transition-colors duration-150 hover:bg-[#f2f4f7] aria-expanded:bg-[#f2f4f7]"
        aria-label={t("nav.profile")}
        data-testid="user-menu"
      >
        <InitialsAvatar name={name} tone="brand" />
        <span className="hidden max-w-44 flex-col leading-tight xl:flex">
          <span className="text-foreground truncate text-sm font-medium">{name}</span>
          <span className="text-muted-foreground truncate text-xs">{t(`roles.${role}`)}</span>
        </span>
        <ChevronDown className="text-muted-foreground hidden size-4 sm:block" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="flex items-center gap-2.5 py-2 font-normal">
          <InitialsAvatar name={name} tone="brand" className="size-9" />
          <span className="min-w-0">
            <span className="text-foreground block truncate text-sm font-medium">{name}</span>
            <span className="text-muted-foreground block truncate text-xs">{t(`roles.${role}`)}</span>
            <span className="text-muted-foreground block truncate text-xs">{email}</span>
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="min-h-10">
          <Link href="/settings">
            <Settings className="size-4" aria-hidden />
            {t("nav.settings")}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="min-h-10">
          <form action={logoutAction} className="w-full">
            <button type="submit" className="flex w-full items-center gap-2" data-testid="logout">
              <LogOut className="size-4" aria-hidden />
              {t("nav.logout")}
            </button>
          </form>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
