import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

export default function LocaleNotFound() {
  const t = useTranslations("notFound");
  return (
    <main className="mx-auto mt-20 max-w-md px-4 text-center">
      <h1 className="text-navy text-xl font-semibold">{t("title")}</h1>
      <p className="text-muted-foreground mt-2 text-sm">{t("text")}</p>
      <Link href="/dashboard" className="text-brand mt-4 inline-block underline">
        {t("back")}
      </Link>
    </main>
  );
}
