import { useTranslations } from "next-intl";
import { ButtonLink, Container } from "@/components/ui";

/** Localized 404, shown inside the site header and footer. */
export default function LocaleNotFound() {
  const t = useTranslations("notFound");

  return (
    <Container className="flex flex-col items-start gap-4 py-24">
      <h1 className="text-3xl font-bold">{t("title")}</h1>
      <p className="max-w-prose text-slate">{t("description")}</p>
      <ButtonLink href="/" variant="secondary">
        {t("backHome")}
      </ButtonLink>
    </Container>
  );
}
