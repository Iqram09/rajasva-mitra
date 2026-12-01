"use client";

import { useEffect, useState } from "react";
import { Bot, ClipboardCheck, FileText, Gavel, History, UserRound } from "lucide-react";
import { cn } from "cn";

const ICONS = { actions: Gavel, overview: UserRound, documents: FileText, verification: ClipboardCheck, ai: Bot, history: History };
export type SectionId = keyof typeof ICONS;

/**
 * Sticky, tab-styled section navigation for the case workspace. Every section stays on the
 * page (nothing is hidden behind a tab), the links are plain anchors that work without
 * JavaScript, and the active tab follows the scroll position.
 */
export function SectionTabs({ label, sections }: { label: string; sections: { id: SectionId; label: string; mobileOnly?: boolean }[] }) {
  const [active, setActive] = useState<string>(sections.some((s) => s.id === "overview") ? "overview" : (sections[0]?.id ?? "overview"));

  useEffect(() => {
    const els = sections.map((s) => document.getElementById(s.id)).filter((el): el is HTMLElement => el !== null);
    if (!("IntersectionObserver" in window) || els.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-130px 0px -55% 0px", threshold: 0 },
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [sections]);

  return (
    <nav
      aria-label={label}
      className="bg-background/95 supports-backdrop-filter:bg-background/80 sticky top-16 z-20 -mx-4 border-b px-4 backdrop-blur-sm sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8"
    >
      <ul className="-mb-px flex [scrollbar-width:none] gap-1 overflow-x-auto">
        {sections.map((s) => {
          const Icon = ICONS[s.id];
          const isActive = active === s.id;
          return (
            <li key={s.id} className={cn("shrink-0", s.mobileOnly && "lg:hidden")}>
              <a
                href={`#${s.id}`}
                onClick={() => setActive(s.id)}
                aria-current={isActive ? "location" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center gap-1.5 border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors duration-150",
                  isActive
                    ? "border-brand text-foreground"
                    : "text-muted-foreground hover:text-foreground border-transparent hover:border-[#d0d5dd]",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {s.label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
