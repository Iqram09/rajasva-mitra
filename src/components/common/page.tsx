import { cn } from "cn";
import type { LucideIcon } from "lucide-react";

/** Page title block: 28px heading, one-line context, actions on the right (wrap on mobile). */
export function PageHeader({
  title,
  subtitle,
  actions,
  meta,
}: {
  title: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  meta?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-foreground text-[26px] leading-tight font-semibold sm:text-[28px] [&:lang(en)]:tracking-tight">{title}</h1>
        {subtitle && <p className="text-muted-foreground mt-1 text-sm">{subtitle}</p>}
        {meta && <div className="mt-2">{meta}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Card section with an optional header row. */
export function Panel({
  title,
  description,
  icon: Icon,
  actions,
  children,
  className,
  id,
  bodyClassName,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  icon?: LucideIcon;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  id?: string;
  bodyClassName?: string;
}) {
  const headingId = id ? `${id}-title` : undefined;
  return (
    <section id={id} aria-labelledby={headingId} className={cn("card min-w-0", className)}>
      {title && (
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 px-5 pt-4 pb-3">
          <div className="flex min-w-0 items-start gap-2.5">
            {Icon && (
              <span className="bg-muted text-navy mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg" aria-hidden>
                <Icon className="size-4" />
              </span>
            )}
            <div className="min-w-0">
              <h2 id={headingId} className="text-foreground text-base leading-snug font-semibold">
                {title}
              </h2>
              {description && <p className="text-muted-foreground mt-0.5 text-[13px]">{description}</p>}
            </div>
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={cn("px-5 pb-5", !title && "pt-5", bodyClassName)}>{children}</div>
    </section>
  );
}

/** Compact, friendly empty state. */
export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
  className,
}: {
  icon?: LucideIcon;
  title?: string;
  text: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 px-4 py-8 text-center", className)}>
      {Icon && (
        <span className="bg-muted text-muted-foreground flex size-10 items-center justify-center rounded-full" aria-hidden>
          <Icon className="size-5" />
        </span>
      )}
      {title && <p className="text-foreground text-sm font-medium">{title}</p>}
      <p className="text-muted-foreground max-w-sm text-sm">{text}</p>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

/** Label/value pair inside a <dl>. */
export function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-muted-foreground text-[13px]">{label}</dt>
      <dd className="text-foreground mt-0.5 text-sm break-words">{children}</dd>
    </div>
  );
}

/** Initials avatar for people (officers, applicants). Purely decorative: names are always shown as text. */
export function InitialsAvatar({ name, className, tone = "neutral" }: { name: string; className?: string; tone?: "neutral" | "brand" }) {
  const initials =
    name
      .replace(/[().,]/g, " ")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => Array.from(w)[0])
      .join("")
      .toUpperCase() || "?";
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold select-none",
        tone === "brand" ? "bg-navy text-white" : "text-navy bg-[#eef2f7]",
        className,
      )}
    >
      {initials}
    </span>
  );
}

/** Small section label used inside panels ("Overdue and urgent", …). */
export function SectionLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <h3 className={cn("text-muted-foreground text-xs font-semibold [&:lang(en)]:tracking-wide [&:lang(en)]:uppercase", className)}>
      {children}
    </h3>
  );
}
