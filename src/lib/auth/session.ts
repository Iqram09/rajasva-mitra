import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { Role } from "@/generated/prisma/enums";
import { SESSION_COOKIE, SESSION_TTL_MS, hashToken, newSessionToken } from "./tokens";

export interface SessionUser {
  id: string;
  name: string;
  nameLocal: string | null;
  email: string;
  role: Role;
  designation: string;
  locale: string;
}

/** Re-touch the session at most every 5 minutes to avoid a write per request. */
const TOUCH_INTERVAL_MS = 5 * 60 * 1000;

export async function createSession(userId: string, userAgent: string | null): Promise<void> {
  const token = newSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.session.create({
    data: { tokenHash: hashToken(token), userId, expiresAt, userAgent: userAgent?.slice(0, 200) ?? null },
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  jar.delete(SESSION_COOKIE);
}

/** Resolves the signed-in officer for this request (memoised per request). */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;

  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      user: {
        select: { id: true, name: true, nameLocal: true, email: true, role: true, designation: true, locale: true, isActive: true },
      },
    },
  });
  if (!session || session.expiresAt.getTime() <= Date.now() || !session.user.isActive) return null;

  if (Date.now() - session.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
    await db.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } }).catch(() => undefined);
  }
  const { id, name, nameLocal, email, role, designation, locale } = session.user;
  return { id, name, nameLocal, email, role, designation, locale };
});

/** For server actions / route handlers: throws instead of redirecting. */
export async function requireActor(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new AppError("UNAUTHENTICATED");
  return user;
}
