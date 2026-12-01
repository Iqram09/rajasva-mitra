"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Languages } from "lucide-react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { locales, type AppLocale } from "@/i18n/routing";
import { saveLocalePreference } from "@/features/auth/actions";
import { cn } from "cn";

/**
 * Switches between हिन्दी / English / मराठी. The router stores the choice in the
 * NEXT_LOCALE cookie; signed-in officers also get it saved on their profile.
 */
export function LanguageSwitcher({ persist = true, className }: { persist?: boolean; className?: string }) {
  const t = useTranslations();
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

  return (
    <div role="group" aria-label={t("nav.language")} className={cn("flex items-center gap-1", className)}>
      <Languages className="text-muted-foreground mr-1 size-4" aria-hidden />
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
            "min-h-9 rounded-md px-2 text-sm font-medium transition-colors disabled:opacity-60",
            l === locale ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted",
          )}
        >
          {t(`languages.${l}`)}
        </button>
      ))}
    </div>
  );
}
