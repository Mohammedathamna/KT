import { getTranslations } from "next-intl/server";
import { Monogram } from "@/components/layout";
import { assessmentHref } from "@/components/layout/nav-items";
import { ArrowForwardIcon, ButtonLink, Container } from "@/components/ui";
import { AssessmentPreview } from "./assessment-preview";

/**
 * Hero (homepage specification section 4): deep navy, text at the start and a product preview
 * at the end on large screens; one column on small screens.
 */
export async function Hero() {
  const t = await getTranslations("home.hero");
  const cta = await getTranslations("cta");

  return (
    <section aria-labelledby="hero-title" className="relative isolate overflow-hidden bg-navy text-white">
      {/* Connected KT geometry, decorative. */}
      <Monogram className="pointer-events-none absolute -end-24 -top-16 -z-10 h-auto w-[36rem] opacity-10" />
      <Container className="grid items-center gap-12 py-16 lg:grid-cols-2 lg:py-24">
        <div className="flex flex-col items-start gap-6">
          <p className="text-sm font-semibold uppercase tracking-wide text-cyan">{t("eyebrow")}</p>
          <h1 id="hero-title" className="text-4xl font-bold tracking-tight text-balance sm:text-5xl lg:text-6xl">
            {t("title")}
          </h1>
          <p className="max-w-xl text-lg text-pretty text-gray-light">{t("body")}</p>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <ButtonLink href={assessmentHref} size="lg">
              {cta("analyze")}
              <ArrowForwardIcon />
            </ButtonLink>
            <ButtonLink href="/services" size="lg" variant="onDark">
              {cta("exploreServices")}
            </ButtonLink>
          </div>
        </div>
        <AssessmentPreview />
      </Container>
    </section>
  );
}
