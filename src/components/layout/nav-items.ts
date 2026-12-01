import type { Role } from "@/generated/prisma/enums";
import { hasPermission } from "@/lib/auth/permissions";

export type NavKey = "dashboard" | "tasks" | "applications" | "history" | "analytics" | "settings";

export interface NavItem {
  key: NavKey;
  href: string;
}

/** Navigation visible to a role. Pages also enforce access on the server. */
export function navItemsFor(role: Role): NavItem[] {
  const items: NavItem[] = [{ key: "dashboard", href: "/dashboard" }];
  if (role !== "ADMIN") items.push({ key: "tasks", href: "/tasks" });
  items.push({ key: "applications", href: "/applications" }, { key: "history", href: "/history" });
  if (hasPermission(role, "analytics:view")) items.push({ key: "analytics", href: "/analytics" });
  items.push({ key: "settings", href: "/settings" });
  return items;
}
