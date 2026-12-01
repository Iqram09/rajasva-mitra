import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ApplicationListView } from "@/components/applications/application-list-view";
import { requireUser } from "@/lib/auth/guards";

export async function generateMetadata({ params }: PageProps<"/[locale]/tasks">): Promise<Metadata> {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: "list" }))("tasksTitle") };
}

export default async function TasksPage({ params, searchParams }: PageProps<"/[locale]/tasks">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const raw = await searchParams;
  // My tasks default to "most pressing first".
  return <ApplicationListView user={user} searchParams={{ sort: "deadline", dir: "asc", ...raw }} mode="tasks" />;
}
