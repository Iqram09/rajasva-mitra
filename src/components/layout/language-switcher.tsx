"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Check, ChevronDown, Languages } from "lucide-react";
import { cn } from "cn";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { usePathname, useRouter } from "@/i18n/navigation";
import { locales, type AppLocale } from "@/i18n/routing";
import { saveLocalePreference } from "@/features/auth/actions";

/** Shared switching logic: the router stores the choice in the NEXT_LOCALE cookie; signed-in officers also get it saved on their profile. */
function useSwitchLocale(persist: boolean) {
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [pending, startTransition] = useTransition();

  function change(next: AppLocale) {
    if (next === locale) return;
    startTransition(async () => {
      if (persist) await saveLocalePreference(next);
      const query = search.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { locale: next });
    });
  }
  return { locale, change, pending };
}

/** Segmented control: हिन्दी · मराठी · English. */
export function LanguageSwitcher({
  persist = true,
  className,
  stretch = false,
}: {
  persist?: boolean;
  className?: string;
  stretch?: boolean;
}) {
  const t = useTranslations();
  const { locale, change, pending } = useSwitchLocale(persist);

  return (
    <div
      role="group"
      aria-label={t("nav.language")}
      className={cn("inline-flex items-center gap-0.5 rounded-lg border bg-[#f9fafb] p-0.5", stretch && "flex", className)}
    >
      <Languages className="text-muted-foreground mx-1.5 size-4 shrink-0" aria-hidden />
      {locales.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          onClick={() => change(l)}
          disabled={pending}
          aria-pressed={l === locale}
          data-testid={`lang-${l}`}
          className={cn(
            "min-h-8 rounded-md px-2.5 text-[13px] font-medium transition-colors duration-150 disabled:opacity-60",
            stretch && "flex-1",
            l === locale ? "text-foreground bg-white shadow-xs ring-1 ring-[#e4e7ec]" : "text-[#475467] hover:text-[#101828]",
          )}
        >
          {t(`languages.${l}`)}
        </button>
      ))}
    </div>
  );
}

/** Compact dropdown for narrow headers (phones). */
export function LanguageMenu({ className }: { className?: string }) {
  const t = useTranslations();
  const { locale, change, pending } = useSwitchLocale(true);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "text-foreground inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-[13px] font-medium hover:bg-[#f2f4f7] disabled:opacity-60",
          className,
        )}
        aria-label={t("nav.language")}
        disabled={pending}
      >
        <Languages className="text-muted-foreground size-4" aria-hidden />
        <span lang={locale}>{t(`languages.${locale}`)}</span>
        <ChevronDown className="text-muted-foreground size-3.5" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel className="text-muted-foreground text-xs font-normal">{t("nav.language")}</DropdownMenuLabel>
        {locales.map((l) => (
          <DropdownMenuItem key={l} onSelect={() => change(l)} lang={l} className="min-h-10">
            <span className="flex-1">{t(`languages.${l}`)}</span>
            {l === locale && <Check className="text-brand size-4" aria-hidden />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
