"use client";

import { useTranslations } from "next-intl";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations();
  return (
    <div role="alert" className="card mx-auto mt-12 max-w-md p-8 text-center">
      <span className="bg-warning-soft text-warning-text mx-auto flex size-12 items-center justify-center rounded-full" aria-hidden>
        <AlertTriangle className="size-6" />
      </span>
      <h1 className="text-foreground mt-4 text-lg font-semibold">{t("errorPage.title")}</h1>
      <p className="text-muted-foreground mt-1 text-sm">{t("errorPage.text")}</p>
      <Button className="mt-6" size="lg" onClick={reset}>
        <RefreshCw aria-hidden /> {t("common.retry")}
      </Button>
    </div>
  );
}
