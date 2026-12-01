"use client";

import { useTranslations } from "next-intl";
import { ChevronDown, LogOut, Settings, UserRound } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link } from "@/i18n/navigation";
import { logoutAction } from "@/features/auth/actions";
import type { Role } from "@/generated/prisma/enums";

export function UserMenu({ name, role, email }: { name: string; role: Role; email: string }) {
  const t = useTranslations();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="hover:bg-muted flex min-h-10 items-center gap-2 rounded-md px-2 text-left"
        aria-label={t("nav.profile")}
        data-testid="user-menu"
      >
        <span className="bg-navy flex size-8 items-center justify-center rounded-full text-white" aria-hidden>
          <UserRound className="size-4" />
        </span>
        <span className="hidden flex-col leading-tight md:flex">
          <span className="text-sm font-medium">{name}</span>
          <span className="text-muted-foreground text-xs">{t(`roles.${role}`)}</span>
        </span>
        <ChevronDown className="text-muted-foreground size-4" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="font-normal">
          <div className="font-medium">{name}</div>
          <div className="text-muted-foreground text-xs">{t(`roles.${role}`)}</div>
          <div className="text-muted-foreground truncate text-xs">{email}</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings className="size-4" aria-hidden />
            {t("nav.settings")}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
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
