import "server-only";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/permissions";
import type { WorkflowAction } from "@/generated/prisma/enums";
import { accessWhere } from "./access";

export const HISTORY_PAGE_SIZE = 25;

/** Office-wide audit log, scoped to the applications the officer may see. */
export async function listEvents(actor: Actor, opts: { page: number; action?: WorkflowAction; q?: string }) {
  const where = {
    application: {
      AND: [
        accessWhere(actor),
        opts.q
          ? {
              OR: [
                { referenceNumber: { contains: opts.q, mode: "insensitive" as const } },
                { applicantName: { contains: opts.q, mode: "insensitive" as const } },
              ],
            }
          : {},
      ],
    },
    ...(opts.action ? { action: opts.action } : {}),
  };
  const [total, items] = await Promise.all([
    db.workflowEvent.count({ where }),
    db.workflowEvent.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (opts.page - 1) * HISTORY_PAGE_SIZE,
      take: HISTORY_PAGE_SIZE,
      include: {
        actor: { select: { name: true, designation: true } },
        application: { select: { id: true, referenceNumber: true, applicantName: true } },
      },
    }),
  ]);
  return { total, items, page: opts.page, pageCount: Math.max(1, Math.ceil(total / HISTORY_PAGE_SIZE)) };
}
