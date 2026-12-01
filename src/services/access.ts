import "server-only";
import { db, type Tx } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { canViewApplication, hasPermission, type Actor } from "@/lib/auth/permissions";
import type { Prisma } from "@/generated/prisma/client";
import { ApplicationStatus, Role } from "@/generated/prisma/enums";

/**
 * Prisma filter implementing record-level visibility (mirrors canViewApplication).
 * Applied to EVERY list/count query so officers never see records outside their scope.
 */
export function accessWhere(actor: Actor): Prisma.ApplicationWhereInput {
  if (hasPermission(actor.role, "application:view_all")) return {};
  const mine: Prisma.ApplicationWhereInput[] = [{ assignedOfficerId: actor.id }, { events: { some: { actorId: actor.id } } }];
  if (actor.role === Role.REVIEWER) {
    mine.push({
      status: {
        in: [ApplicationStatus.SECONDARY_REVIEW, ApplicationStatus.FINAL_REVIEW, ApplicationStatus.APPROVED, ApplicationStatus.REJECTED],
      },
    });
  }
  return { OR: mine };
}

/**
 * Loads the access facts for one application. Unknown and not-visible applications
 * both raise NOT_FOUND so record existence is not disclosed.
 */
export async function assertCanView(actor: Actor, applicationId: string, client: Tx | typeof db = db) {
  const app = await client.application.findUnique({
    where: { id: applicationId },
    select: { id: true, status: true, assignedOfficerId: true, version: true },
  });
  if (!app) throw new AppError("NOT_FOUND");
  const handled =
    app.assignedOfficerId === actor.id || (await client.workflowEvent.count({ where: { applicationId, actorId: actor.id }, take: 1 })) > 0;
  if (!canViewApplication(actor, { status: app.status, assignedOfficerId: app.assignedOfficerId, actorHasHandled: handled })) {
    throw new AppError("NOT_FOUND");
  }
  return app;
}

export interface LockedApplication {
  id: string;
  status: ApplicationStatus;
  assignedOfficerId: string | null;
  version: number;
}

/**
 * Locks the application row for the rest of the transaction (SELECT … FOR UPDATE).
 * All mutations of an application take this lock first, which serialises concurrent
 * writers; the `version` column additionally detects stale screens (optimistic locking).
 */
export async function lockApplication(tx: Tx, applicationId: string): Promise<LockedApplication> {
  const rows = await tx.$queryRaw<LockedApplication[]>`
    SELECT "id", "status"::text AS "status", "assignedOfficerId", "version"
    FROM "Application" WHERE "id" = ${applicationId} FOR UPDATE`;
  const row = rows[0];
  if (!row) throw new AppError("NOT_FOUND");
  return row;
}
