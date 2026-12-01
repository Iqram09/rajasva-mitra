import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Languages, UserRound, Users } from "lucide-react";
import { Field, InitialsAvatar, PageHeader, Panel } from "@/components/common/page";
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
  const displayName = locale !== "en" && user.nameLocal ? user.nameLocal : user.name;

  return (
    <>
      <PageHeader title={t("settings.title")} />
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <Panel title={t("settings.profile")} icon={UserRound}>
          <div className="mb-5 flex items-center gap-3.5">
            <InitialsAvatar name={displayName} tone="brand" className="size-12 text-base" />
            <div className="min-w-0">
              <p className="text-foreground truncate text-base font-semibold">{displayName}</p>
              <span className="border-info-border bg-info-soft mt-0.5 inline-flex rounded-full border px-2 text-xs leading-5 font-medium text-[#1d4ed8]">
                {t(`roles.${user.role}`)}
              </span>
            </div>
          </div>
          <dl className="grid gap-4 border-t pt-4 sm:grid-cols-2">
            <Field label={t("settings.name")}>
              {user.name}
              {user.nameLocal && <span className="text-muted-foreground block">{user.nameLocal}</span>}
            </Field>
            <Field label={t("settings.email")}>{user.email}</Field>
            <Field label={t("settings.role")}>{t(`roles.${user.role}`)}</Field>
            <Field label={t("settings.designation")}>{user.designation}</Field>
          </dl>
        </Panel>
        <Panel title={t("settings.language")} description={t("settings.languageHelp")} icon={Languages}>
          <LanguageSwitcher className="w-full max-w-sm" stretch />
        </Panel>
        {canManage && (
          <Panel title={t("settings.users")} description={t("settings.usersHelp")} icon={Users} className="lg:col-span-2">
            <UserAdmin users={users} selfId={user.id} />
          </Panel>
        )}
      </div>
    </>
  );
}
