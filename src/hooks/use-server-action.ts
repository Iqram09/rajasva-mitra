"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";
import type { ActionResult } from "@/lib/errors";

/**
 * Runs a server action with consistent UX: pending state, localized error toasts,
 * and a refresh on success or on a concurrency conflict (so the officer sees the
 * latest state instead of acting on a stale screen).
 */
export function useServerAction() {
  const t = useTranslations();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function run<T>(
    action: () => Promise<ActionResult<T>>,
    opts: { success?: string; onSuccess?: (data: T) => void; onError?: (r: Extract<ActionResult<T>, { ok: false }>) => void } = {},
  ) {
    startTransition(async () => {
      const res = await action();
      if (res.ok) {
        if (opts.success) toast.success(opts.success);
        opts.onSuccess?.(res.data);
        router.refresh();
        return;
      }
      if (res.error === "CONFLICT") {
        toast.error(t("detail.conflict"));
        router.refresh();
      } else if (res.error === "UNAUTHENTICATED") {
        toast.error(t("errors.UNAUTHENTICATED"));
        router.replace("/login");
      } else {
        toast.error(t(`errors.${res.error}`));
      }
      opts.onError?.(res);
    });
  }

  return { pending, run };
}
