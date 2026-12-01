import "server-only";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { burnPasswordCheck, verifyPassword } from "@/lib/auth/password";
import { hashIp } from "@/lib/auth/tokens";

export const LOGIN_LIMITS = {
  windowMs: 15 * 60 * 1000,
  /** Failed attempts allowed per account within the window. */
  perIdentifier: 5,
  /** Failed attempts allowed per client IP within the window. */
  perIp: 20,
} as const;

/**
 * Verifies credentials with brute-force protection. Responses do not reveal whether
 * the e-mail exists; unknown accounts take the same bcrypt time as known ones.
 */
export async function authenticate(email: string, password: string, ip: string) {
  const ipHash = hashIp(ip);
  const since = new Date(Date.now() - LOGIN_LIMITS.windowMs);
  const [byIdentifier, byIp] = await Promise.all([
    db.authAttempt.count({ where: { identifier: email, success: false, createdAt: { gte: since } } }),
    db.authAttempt.count({ where: { ipHash, success: false, createdAt: { gte: since } } }),
  ]);
  if (byIdentifier >= LOGIN_LIMITS.perIdentifier || byIp >= LOGIN_LIMITS.perIp) {
    throw new AppError("RATE_LIMITED");
  }

  const user = await db.user.findUnique({
    where: { email },
    select: { id: true, passwordHash: true, isActive: true, locale: true },
  });
  const valid = user ? await verifyPassword(password, user.passwordHash) : await burnPasswordCheck(password);

  await db.authAttempt.create({ data: { identifier: email, ipHash, success: valid } });
  if (!user || !valid) throw new AppError("INVALID_CREDENTIALS");
  if (!user.isActive) throw new AppError("ACCOUNT_DISABLED");

  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  return { id: user.id, locale: user.locale };
}
