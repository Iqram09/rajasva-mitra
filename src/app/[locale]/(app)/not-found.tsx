import { useTranslations } from "next-intl";
import { FileQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

export default function NotFound() {
  const t = useTranslations("notFound");
  return (
    <div className="card mx-auto mt-12 max-w-md p-8 text-center" data-testid="not-found">
      <span className="bg-muted text-muted-foreground mx-auto flex size-12 items-center justify-center rounded-full" aria-hidden>
        <FileQuestion className="size-6" />
      </span>
      <h1 className="text-foreground mt-4 text-lg font-semibold">{t("title")}</h1>
      <p className="text-muted-foreground mt-1 text-sm">{t("text")}</p>
      <Button asChild className="mt-6" size="lg">
        <Link href="/dashboard">{t("back")}</Link>
      </Button>
    </div>
  );
}
