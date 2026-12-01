import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/common/page";
import { NewApplicationForm } from "@/components/applications/new-application-form";
import { requirePermission } from "@/lib/auth/guards";

export async function generateMetadata({ params }: PageProps<"/[locale]/applications/new">): Promise<Metadata> {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: "newApplication" }))("title") };
}

/** Current Indian financial year label, e.g. "2026-27" from April 2026. */
function currentFinancialYear(now: Date): string {
  const start = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

export default async function NewApplicationPage({ params }: PageProps<"/[locale]/applications/new">) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requirePermission("application:create");
  const t = await getTranslations("newApplication");
  // Income certificates normally certify the previous, completed financial year.
  const [start] = currentFinancialYear(new Date()).split("-").map(Number);
  const previous = `${start! - 1}-${String(start! % 100).padStart(2, "0")}`;
  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <NewApplicationForm defaultIncomeYear={previous} />
    </>
  );
}
