import { getTranslations } from "next-intl/server";
import { assessmentHref } from "@/components/layout/nav-items";
import { ArrowForwardIcon, ButtonLink, Container } from "@/components/ui";

/**
 * Closing call to action (homepage specification section 13), reused at the end of inner pages.
 * Primary: the website assessment. Secondary: talk to the team.
 */
export async function CtaBand() {
  const t = await getTranslations("home.finalCta");
  const cta = await getTranslations("cta");

  return (
    <section aria-labelledby="final-cta" className="border-b border-slate bg-navy py-16 text-white lg:py-20">
      <Container className="flex flex-col items-start gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex max-w-2xl flex-col gap-3">
          <h2 id="final-cta" className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">
            {t("title")}
          </h2>
          <p className="text-lg text-gray-light">{t("body")}</p>
        </div>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <ButtonLink href={assessmentHref} size="lg">
            {cta("startAssessment")}
            <ArrowForwardIcon />
          </ButtonLink>
          <ButtonLink href="/contact" size="lg" variant="onDark">
            {cta("talk")}
          </ButtonLink>
        </div>
      </Container>
    </section>
  );
}
