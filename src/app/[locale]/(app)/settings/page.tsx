import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Languages, UserRound, Users } from "lucide-react";
import { Field, PageHeader, Panel } from "@/components/common/page";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { UserAdmin } from "@/components/admin/user-admin";
import { requireUser } from "@/lib/auth/guards";
import { hasPermission } from "@/lib/auth/permissions";
import { listUsers } from "@/services/users";

export async function generateMetadata({ params }: PageProps<"/[locale]/settings">): Promise<Metadata> {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: "settings" }))("title") };
}

export default async function SettingsPage({ params }: PageProps<"/[locale]/settings">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const t = await getTranslations();
  const canManage = hasPermission(user.role, "users:manage");
  const users = canManage ? await listUsers(user) : [];

  return (
    <>
      <PageHeader title={t("settings.title")} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={t("settings.profile")} icon={UserRound}>
          <dl className="grid gap-3 sm:grid-cols-2">
            <Field label={t("settings.name")}>
              {user.name}
              {user.nameLocal && <span className="text-muted-foreground block">{user.nameLocal}</span>}
            </Field>
            <Field label={t("settings.email")}>{user.email}</Field>
            <Field label={t("settings.role")}>{t(`roles.${user.role}`)}</Field>
            <Field label={t("settings.designation")}>{user.designation}</Field>
          </dl>
        </Panel>
        <Panel title={t("settings.language")} icon={Languages}>
          <p className="text-muted-foreground mb-3 text-sm">{t("settings.languageHelp")}</p>
          <LanguageSwitcher />
        </Panel>
        {canManage && (
          <Panel title={t("settings.users")} icon={Users} className="lg:col-span-2">
            <p className="text-muted-foreground mb-3 text-sm">{t("settings.usersHelp")}</p>
            <UserAdmin users={users} selfId={user.id} />
          </Panel>
        )}
      </div>
    </>
  );
}
