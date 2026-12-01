import "server-only";
import { getLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { redirect } from "@/i18n/navigation";
import { getCurrentUser, type SessionUser } from "./session";
import { hasPermission, type Permission } from "./permissions";

/** For pages: redirect to the login page when there is no valid session. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    const locale = await getLocale();
    redirect({ href: "/login", locale });
    throw new Error("unreachable");
  }
  return user;
}

/**
 * For pages that need a specific permission. Unauthorised officers get a 404 so the
 * existence of administrative pages is not revealed.
 */
export async function requirePermission(permission: Permission): Promise<SessionUser> {
  const user = await requireUser();
  if (!hasPermission(user.role, permission)) notFound();
  return user;
}
