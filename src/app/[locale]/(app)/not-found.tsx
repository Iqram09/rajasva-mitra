import { useTranslations } from "next-intl";
import { FileQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

export default function NotFound() {
  const t = useTranslations("notFound");
  return (
    <div className="bg-card mx-auto mt-10 max-w-md rounded-lg border p-6 text-center" data-testid="not-found">
      <FileQuestion className="text-muted-foreground mx-auto size-8" aria-hidden />
      <h1 className="mt-2 text-lg font-semibold">{t("title")}</h1>
      <p className="text-muted-foreground mt-1 text-sm">{t("text")}</p>
      <Button asChild className="mt-4" size="lg">
        <Link href="/dashboard">{t("back")}</Link>
      </Button>
    </div>
  );
}
