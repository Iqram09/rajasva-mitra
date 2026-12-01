"use client";

import { useTranslations } from "next-intl";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations();
  return (
    <div role="alert" className="bg-card mx-auto mt-10 max-w-md rounded-lg border p-6 text-center">
      <AlertTriangle className="text-warning mx-auto size-8" aria-hidden />
      <h1 className="mt-2 text-lg font-semibold">{t("errorPage.title")}</h1>
      <p className="text-muted-foreground mt-1 text-sm">{t("errorPage.text")}</p>
      <Button className="mt-4" size="lg" onClick={reset}>
        <RefreshCw aria-hidden /> {t("common.retry")}
      </Button>
    </div>
  );
}
