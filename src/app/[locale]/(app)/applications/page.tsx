import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ApplicationListView } from "@/components/applications/application-list-view";
import { requireUser } from "@/lib/auth/guards";

export async function generateMetadata({ params }: PageProps<"/[locale]/applications">): Promise<Metadata> {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: "list" }))("title") };
}

export default async function ApplicationsPage({ params, searchParams }: PageProps<"/[locale]/applications">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  return <ApplicationListView user={user} searchParams={await searchParams} mode="all" />;
}
