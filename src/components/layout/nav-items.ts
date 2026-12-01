import type { Role } from "@/generated/prisma/enums";
import { hasPermission } from "@/lib/auth/permissions";

export type NavKey = "dashboard" | "tasks" | "applications" | "history" | "analytics" | "settings";
export type NavGroup = "workspace" | "management" | "preferences";

export interface NavItem {
  key: NavKey;
  href: string;
  group: NavGroup;
}

export const NAV_GROUPS: NavGroup[] = ["workspace", "management", "preferences"];

/** Navigation visible to a role. Pages also enforce access on the server. */
export function navItemsFor(role: Role): NavItem[] {
  const items: NavItem[] = [{ key: "dashboard", href: "/dashboard", group: "workspace" }];
  if (role !== "ADMIN") items.push({ key: "tasks", href: "/tasks", group: "workspace" });
  items.push({ key: "applications", href: "/applications", group: "workspace" });
  items.push({ key: "history", href: "/history", group: "management" });
  if (hasPermission(role, "analytics:view")) items.push({ key: "analytics", href: "/analytics", group: "management" });
  items.push({ key: "settings", href: "/settings", group: "preferences" });
  return items;
}
