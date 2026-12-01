"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Loader2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createUserAction, setUserActiveAction } from "@/features/admin/actions";
import { useServerAction } from "@/hooks/use-server-action";
import { formatDateTime } from "@/lib/format";
import type { Role } from "@/generated/prisma/enums";

interface UserRow {
  id: string;
  name: string;
  email: string;
  role: Role;
  designation: string;
  isActive: boolean;
  lastLoginAt: Date | null;
  _count: { assignedApplications: number };
}

const ROLES: Role[] = ["CLERK", "REVIEWER", "APPROVING_OFFICER", "ADMIN"];

export function UserAdmin({ users, selfId }: { users: UserRow[]; selfId: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const { pending, run } = useServerAction();
  const [form, setForm] = useState({ name: "", email: "", role: "CLERK" as Role, designation: "", password: "" });
  const [errors, setErrors] = useState<Record<string, string[]>>({});

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm" data-testid="users-table">
          <thead className="text-muted-foreground border-b bg-[#f9fafb] text-left text-xs">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">
                {t("settings.name")}
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                {t("settings.role")}
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                {t("settings.assigned")}
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                {t("settings.lastLogin")}
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                <span className="sr-only">{t("list.columns.actions")}</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-3">
                  <div className="text-foreground font-medium">{u.name}</div>
                  <div className="text-muted-foreground text-xs">{u.email}</div>
                </td>
                <td className="px-4 py-3">
                  {t(`roles.${u.role}`)}
                  <div className="text-muted-foreground text-xs">{u.designation}</div>
                </td>
                <td className="px-4 py-3 tabular-nums">{u._count.assignedApplications}</td>
                <td className="text-muted-foreground px-4 py-3 text-xs">
                  {u.lastLoginAt ? formatDateTime(locale, u.lastLoginAt) : t("settings.never")}
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <span
                    className={
                      u.isActive
                        ? "border-success-border bg-success-soft text-success mr-2 inline-flex rounded-full border px-2 text-xs leading-5 font-medium"
                        : "text-muted-foreground mr-2 inline-flex rounded-full border bg-[#f9fafb] px-2 text-xs leading-5 font-medium"
                    }
                  >
                    {u.isActive ? t("settings.active") : t("settings.inactive")}
                  </span>
                  {u.id !== selfId && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={pending}
                      onClick={() => run(() => setUserActiveAction({ userId: u.id, isActive: !u.isActive }))}
                    >
                      {u.isActive ? t("settings.deactivate") : t("settings.activate")}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form
        className="grid gap-3 rounded-xl border bg-[#f9fafb] p-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          setErrors({});
          run(() => createUserAction(form), {
            success: t("settings.created"),
            onSuccess: () => setForm({ name: "", email: "", role: "CLERK", designation: "", password: "" }),
            onError: (r) => setErrors(r.fieldErrors ?? {}),
          });
        }}
      >
        <h3 className="flex items-center gap-2 text-sm font-semibold sm:col-span-2">
          <UserPlus className="size-4" aria-hidden />
          {t("settings.addUser")}
        </h3>
        {(["name", "email", "designation", "password"] as const).map((k) => (
          <div key={k} className="space-y-1">
            <Label htmlFor={`u-${k}`}>{t(`settings.${k}`)}</Label>
            <Input
              id={`u-${k}`}
              type={k === "password" ? "password" : k === "email" ? "email" : "text"}
              autoComplete={k === "password" ? "new-password" : "off"}
              value={form[k]}
              onChange={(e) => setForm({ ...form, [k]: e.target.value })}
              aria-invalid={!!errors[k]}
            />
            {errors[k]?.[0] && <p className="text-danger text-sm">{t(`validation.${errors[k][0]}`)}</p>}
          </div>
        ))}
        <div className="space-y-1">
          <Label htmlFor="u-role">{t("settings.role")}</Label>
          <select
            id="u-role"
            className="select-native"
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value as Role })}
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {t(`roles.${r}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-end">
          <Button type="submit" disabled={pending} className="h-10">
            {pending && <Loader2 className="animate-spin" aria-hidden />}
            {t("settings.addUser")}
          </Button>
        </div>
      </form>
    </div>
  );
}
