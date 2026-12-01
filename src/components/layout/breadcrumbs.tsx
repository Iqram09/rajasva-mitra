"use client";

import { useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { Link, usePathname } from "@/i18n/navigation";

interface Crumb {
  label: string;
  href?: string;
}

/** Breadcrumb derived from the route; only real pages appear. On phones only the current page is shown. */
export function Breadcrumbs() {
  const t = useTranslations();
  const pathname = usePathname();
  const [section, sub] = pathname.split("/").filter(Boolean);

  const SECTIONS: Record<string, string> = {
    dashboard: t("nav.dashboard"),
    tasks: t("nav.tasks"),
    applications: t("nav.applications"),
    history: t("nav.history"),
    analytics: t("nav.analytics"),
    settings: t("nav.settings"),
  };
  if (!section || !SECTIONS[section]) return null;

  const crumbs: Crumb[] = [{ label: SECTIONS[section], href: `/${section}` }];
  if (section === "applications" && sub) crumbs.push({ label: sub === "new" ? t("nav.newApplication") : t("detail.breadcrumb") });

  return (
    <nav aria-label={t("nav.breadcrumb")} className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={i} className={last ? "flex min-w-0 items-center gap-1.5" : "hidden items-center gap-1.5 sm:flex"}>
              {i > 0 && <ChevronRight className="text-subtle hidden size-4 shrink-0 sm:block" aria-hidden />}
              {last ? (
                <span aria-current="page" className="text-foreground truncate font-semibold">
                  {c.label}
                </span>
              ) : (
                <Link href={c.href!} className="text-muted-foreground hover:text-foreground truncate transition-colors">
                  {c.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
