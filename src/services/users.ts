import "server-only";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { hasPermission, type Actor } from "@/lib/auth/permissions";
import { hashPassword } from "@/lib/auth/password";
import { isAppLocale } from "@/i18n/routing";
import type { Role } from "@/generated/prisma/enums";

export async function listUsers(actor: Actor) {
  if (!hasPermission(actor.role, "users:manage")) throw new AppError("FORBIDDEN");
  return db.user.findMany({
    orderBy: [{ role: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      designation: true,
      isActive: true,
      lastLoginAt: true,
      _count: { select: { assignedApplications: true } },
    },
  });
}

export async function createUser(actor: Actor, input: { name: string; email: string; role: Role; designation: string; password: string }) {
  if (!hasPermission(actor.role, "users:manage")) throw new AppError("FORBIDDEN");
  const exists = await db.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (exists) throw new AppError("VALIDATION", "email exists", { email: ["emailTaken"] });
  return db.user.create({
    data: {
      name: input.name,
      email: input.email,
      role: input.role,
      designation: input.designation,
      passwordHash: await hashPassword(input.password),
    },
    select: { id: true },
  });
}

/** Activates/deactivates an account. Deactivation ends the user's sessions immediately. */
export async function setUserActive(actor: Actor, userId: string, isActive: boolean) {
  if (!hasPermission(actor.role, "users:manage")) throw new AppError("FORBIDDEN");
  if (userId === actor.id) throw new AppError("VALIDATION", "cannot change own status");
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { isActive } });
    if (!isActive) await tx.session.deleteMany({ where: { userId } });
  });
}

export async function setUserLocale(userId: string, locale: string) {
  if (!isAppLocale(locale)) throw new AppError("VALIDATION");
  await db.user.update({ where: { id: userId }, data: { locale } });
}
