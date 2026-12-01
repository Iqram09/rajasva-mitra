import { defineRouting } from "next-intl/routing";

/** Display order everywhere (language switcher, settings): Hindi, Marathi, English. */
export const locales = ["hi", "mr", "en"] as const;
export type AppLocale = (typeof locales)[number];

export const routing = defineRouting({
  locales,
  // Hindi is the default interface language.
  defaultLocale: "hi",
  localePrefix: "always",
  // Officers choose a language explicitly; the choice is remembered in a cookie and on their profile.
  localeDetection: false,
  localeCookie: { name: "NEXT_LOCALE", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" },
});

export function isAppLocale(value: unknown): value is AppLocale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

/** BCP 47 tags used for Intl formatting (Indian conventions: lakh/crore grouping, INR). */
export const INTL_LOCALE: Record<AppLocale, string> = {
  hi: "hi-IN",
  en: "en-IN",
  mr: "mr-IN",
};
