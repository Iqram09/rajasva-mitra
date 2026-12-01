import { cn } from "cn";

/**
 * Rajasva Mitra mark: a document with a verification check — "a case, verified".
 * Deliberately not a seal, emblem or any official government symbol.
 * The same drawing is used for the favicon (src/app/icon.svg).
 */
export function BrandMark({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  const tile = inverted ? "#FFFFFF" : "#142D4E";
  const page = inverted ? "#142D4E" : "#FFFFFF";
  const lines = inverted ? "#FFFFFF" : "#142D4E";
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8 shrink-0", className)} aria-hidden focusable="false">
      <rect width="32" height="32" rx="8" fill={tile} />
      <path d="M11 6.5h7.5L23 11v11.5a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2v-14a2 2 0 0 1 2-2Z" fill={page} />
      <path d="M18.5 6.5V9.5a1.5 1.5 0 0 0 1.5 1.5H23" fill="#BFDBFE" />
      <path d="M12.2 14h6.6M12.2 17.4h4.2" stroke={lines} strokeOpacity={0.35} strokeWidth={1.6} strokeLinecap="round" />
      <circle cx="22" cy="22.5" r="5.25" fill="#2563EB" stroke={tile} strokeWidth={1.5} />
      <path d="m19.7 22.6 1.6 1.6 3.1-3.3" fill="none" stroke="#FFFFFF" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Mark + bilingual wordmark. `compact` hides the text (collapsed sidebar). */
export function BrandLogo({
  name,
  nameLocal,
  compact = false,
  inverted = false,
  className,
}: {
  name: string;
  nameLocal: string;
  compact?: boolean;
  inverted?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <BrandMark inverted={inverted} />
      {!compact && (
        <span className="min-w-0 leading-tight">
          <span className={cn("block truncate text-[15px] font-semibold tracking-tight", inverted ? "text-white" : "text-navy")}>
            {name}
          </span>
          <span lang="hi" className={cn("block truncate text-xs", inverted ? "text-blue-100" : "text-muted-foreground")}>
            {nameLocal}
          </span>
        </span>
      )}
    </span>
  );
}
