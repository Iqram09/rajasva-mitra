/**
 * Role-based and record-level permissions. Pure functions so they can be unit
 * tested and shared with the UI; the server ALWAYS re-checks them.
 *
 * Administrators manage users, assignments and oversight, but are deliberately
 * excluded from every workflow decision (see machine.ts: ADMIN is in no transition).
 */
import { ApplicationStatus, Role } from "@/generated/prisma/enums";
import { responsibleRole } from "@/lib/workflow/machine";

export const PERMISSIONS = [
  "application:create",
  "application:view_all",
  "application:reassign",
  "audit:view_all",
  "analytics:view",
  "users:manage",
  "ai:request",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  [Role.CLERK]: ["application:create", "ai:request", "analytics:view"],
  [Role.REVIEWER]: ["ai:request", "analytics:view"],
  [Role.APPROVING_OFFICER]: ["application:view_all", "audit:view_all", "ai:request", "analytics:view"],
  [Role.ADMIN]: ["application:create", "application:view_all", "application:reassign", "audit:view_all", "analytics:view", "users:manage"],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export interface Actor {
  id: string;
  role: Role;
}

export interface ApplicationAccessFacts {
  status: ApplicationStatus;
  assignedOfficerId: string | null;
  /** Whether the actor has previously acted on this application (appears in its audit trail). */
  actorHasHandled: boolean;
}

/** Statuses a reviewer (Awwal Karkun) can see without being assigned. */
const REVIEWER_VISIBLE: readonly ApplicationStatus[] = [
  ApplicationStatus.SECONDARY_REVIEW,
  ApplicationStatus.FINAL_REVIEW,
  ApplicationStatus.APPROVED,
  ApplicationStatus.REJECTED,
];

/**
 * Record-level visibility:
 *  - Approving officer and admin: all applications (office oversight).
 *  - Reviewer: everything that reached secondary review or later, plus anything they handled.
 *  - Clerk: applications assigned to them or that they handled.
 */
export function canViewApplication(actor: Actor, app: ApplicationAccessFacts): boolean {
  if (hasPermission(actor.role, "application:view_all")) return true;
  if (app.assignedOfficerId === actor.id || app.actorHasHandled) return true;
  if (actor.role === Role.REVIEWER) return REVIEWER_VISIBLE.includes(app.status);
  return false;
}

/**
 * Whether the actor may do stage work (record checks, upload documents, request AI,
 * manage income entries) on the application in its current status.
 */
export function canWorkOnApplication(actor: Actor, app: Pick<ApplicationAccessFacts, "status" | "assignedOfficerId">): boolean {
  const role = responsibleRole(app.status);
  return role !== null && role === actor.role && app.assignedOfficerId === actor.id;
}

/** Documents may be added during intake/verification, and while recording a correction. */
export function canUploadDocuments(actor: Actor, app: Pick<ApplicationAccessFacts, "status" | "assignedOfficerId">): boolean {
  const statuses: readonly ApplicationStatus[] = [
    ApplicationStatus.RECEIVED,
    ApplicationStatus.DOCUMENT_VERIFICATION,
    ApplicationStatus.RETURNED,
  ];
  return actor.role === Role.CLERK && statuses.includes(app.status) && app.assignedOfficerId === actor.id;
}
