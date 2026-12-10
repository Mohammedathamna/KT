import { getTranslations } from "next-intl/server";
import { Container } from "@/components/ui";
import { resolveRouteLocale } from "@/i18n/locale";

// Placeholder until the homepage is built in milestone M2.
export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  await resolveRouteLocale(params);
  const t = await getTranslations("home");
  const common = await getTranslations("common");

  return (
    <section className="bg-navy py-24 text-center">
      <Container className="flex flex-col items-center gap-4">
        <h1 lang="en" dir="ltr" className="text-4xl font-bold text-white">
          {t("title")}
        </h1>
        <p className="text-lg text-cyan">{common("tagline")}</p>
        <p className="text-sm text-gray-light">{t("status")}</p>
      </Container>
    </section>
  );
}
