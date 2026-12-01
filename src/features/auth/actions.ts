"use server";

import { headers } from "next/headers";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { isAppLocale } from "@/i18n/routing";
import { createSession, destroySession, requireActor } from "@/lib/auth/session";
import type { ActionResult } from "@/lib/errors";
import { LoginSchema } from "@/lib/validation/schemas";
import { authenticate } from "@/services/auth";
import { setUserLocale } from "@/services/users";
import { fieldErrors, toActionError } from "../action-utils";

async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

export async function loginAction(raw: { email: string; password: string }): Promise<ActionResult<{ locale: string }>> {
  const parsed = LoginSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "VALIDATION", fieldErrors: fieldErrors(parsed.error) };
  try {
    const user = await authenticate(parsed.data.email, parsed.data.password, await clientIp());
    await createSession(user.id, (await headers()).get("user-agent"));
    // Keep the language the officer is currently using and remember it on the profile.
    const locale = await getLocale();
    if (isAppLocale(locale) && locale !== user.locale) await setUserLocale(user.id, locale);
    return { ok: true, data: { locale } };
  } catch (e) {
    return toActionError(e);
  }
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect({ href: "/login", locale: await getLocale() });
}

/** Persists the officer's language preference (the locale cookie is set by the router). */
export async function saveLocalePreference(locale: string): Promise<ActionResult> {
  try {
    const actor = await requireActor();
    await setUserLocale(actor.id, locale);
    return { ok: true, data: undefined };
  } catch (e) {
    return toActionError(e);
  }
}
