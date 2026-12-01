/**
 * Locale-aware formatting (Indian conventions). Uses Latin digits in every locale
 * so reference numbers and amounts stay easy to read aloud and compare on the phone.
 */
import { INTL_LOCALE, isAppLocale } from "@/i18n/routing";
import { paiseToRupees } from "@/lib/income";

const TZ = "Asia/Kolkata";

function tag(locale: string): string {
  return isAppLocale(locale) ? INTL_LOCALE[locale] : "en-IN";
}

/**
 * Number locale. ICU's Marathi data groups digits the Western way (240,000), while
 * offices in Maharashtra write lakh grouping (2,40,000) — so Marathi uses en-IN numbers.
 */
function numberTag(locale: string): string {
  return locale === "mr" ? "en-IN" : tag(locale);
}

export function formatDate(locale: string, d: Date | string): string {
  return new Intl.DateTimeFormat(tag(locale), {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: TZ,
    numberingSystem: "latn",
  }).format(new Date(d));
}

export function formatDateTime(locale: string, d: Date | string): string {
  return new Intl.DateTimeFormat(tag(locale), {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TZ,
    numberingSystem: "latn",
  }).format(new Date(d));
}

/** Formats integer paise as Indian rupees with lakh grouping, e.g. ₹2,40,000. */
export function formatINR(locale: string, paise: number): string {
  return new Intl.NumberFormat(numberTag(locale), {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
    numberingSystem: "latn",
  }).format(paiseToRupees(paise));
}

export function formatNumber(locale: string, n: number, fractionDigits = 0): string {
  return new Intl.NumberFormat(numberTag(locale), {
    maximumFractionDigits: fractionDigits,
    minimumFractionDigits: fractionDigits,
    numberingSystem: "latn",
  }).format(n);
}

export function formatPercent(locale: string, ratio: number | null): string {
  if (ratio === null) return "—";
  return new Intl.NumberFormat(numberTag(locale), { style: "percent", maximumFractionDigits: 1, numberingSystem: "latn" }).format(ratio);
}

/** yyyy-mm-dd of the IST calendar day (for date inputs). */
export function isoDay(d: Date): string {
  return new Date(d.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

/** Weekday and full date in IST, e.g. "Tuesday, 1 December 2026" (dashboard greeting). */
export function formatLongDate(locale: string, d: Date | string): string {
  return new Intl.DateTimeFormat(tag(locale), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: TZ,
    numberingSystem: "latn",
  }).format(new Date(d));
}
