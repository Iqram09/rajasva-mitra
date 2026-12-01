import { useTranslations } from "next-intl";
import { BrandMark } from "@/components/brand/brand-mark";
import { Link } from "@/i18n/navigation";

export default function LocaleNotFound() {
  const t = useTranslations("notFound");
  return (
    <main className="mx-auto mt-24 max-w-md px-4 text-center">
      <BrandMark className="mx-auto size-10" />
      <h1 className="text-foreground mt-5 text-xl font-semibold">{t("title")}</h1>
      <p className="text-muted-foreground mt-2 text-sm">{t("text")}</p>
      <Link
        href="/dashboard"
        className="bg-primary text-primary-foreground mt-6 inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-medium shadow-xs"
      >
        {t("back")}
      </Link>
    </main>
  );
}
