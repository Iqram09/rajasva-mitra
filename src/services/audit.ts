import "server-only";
import type { Tx } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import type { ApplicationStatus, Role, WorkflowAction } from "@/generated/prisma/enums";

export interface AuditEventInput {
  applicationId: string;
  actor: { id: string; role: Role } | null;
  action: WorkflowAction;
  fromStatus?: ApplicationStatus | null;
  toStatus?: ApplicationStatus | null;
  remarks?: string | null;
  metadata?: Prisma.InputJsonValue;
}

/**
 * Appends an audit event. Always called inside the same transaction as the change
 * it describes, so the trail can never disagree with the data. The table is
 * append-only at the database level (trigger), so there is no update/delete API.
 */
export async function recordEvent(tx: Tx, e: AuditEventInput): Promise<void> {
  await tx.workflowEvent.create({
    data: {
      applicationId: e.applicationId,
      actorId: e.actor?.id ?? null,
      actorRole: e.actor?.role ?? null,
      action: e.action,
      fromStatus: e.fromStatus ?? null,
      toStatus: e.toStatus ?? null,
      remarks: e.remarks?.trim() || null,
      metadata: e.metadata,
    },
  });
}
