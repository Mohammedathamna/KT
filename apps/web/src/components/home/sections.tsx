import { getTranslations } from "next-intl/server";
import { serviceLinks, solutionLinks } from "@/components/layout/nav-items";
import { Section, SectionHeading, ServiceCard, SolutionCard } from "@/components/marketing";
import { ArrowForwardIcon, Card, CodeIcon, GaugeIcon, LayoutIcon, PhoneIcon } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { logger } from "@/lib/logger";
import { CaseStudyCard, type CaseStudySummary, listCaseStudies } from "@/modules/content";

/** Problem section (homepage specification section 5): four problem cards on soft gray. */
export async function ProblemSection() {
  const t = await getTranslations("home.problem");
  const items = [
    { key: "performance", Icon: GaugeIcon },
    { key: "mobile", Icon: PhoneIcon },
    { key: "design", Icon: LayoutIcon },
    { key: "technical", Icon: CodeIcon },
  ] as const;

  return (
    <Section tone="gray" labelledBy="problem-title">
      <SectionHeading id="problem-title" tone="gray" title={t("title")} intro={t("intro")} />
      <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {items.map(({ key, Icon }) => (
          <li key={key}>
            <Card className="h-full">
              <span className="flex size-11 items-center justify-center rounded-lg bg-navy text-cyan">
                <Icon className="size-6" />
              </span>
              <h3 className="text-lg font-bold">{t(`items.${key}.title`)}</h3>
              <p className="text-slate">{t(`items.${key}.body`)}</p>
            </Card>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** Methodology (section 6): Discover → Modernize → Optimize as a connected, ordered flow. */
export async function ApproachSection() {
  const t = await getTranslations("home.approach");
  const steps = ["discover", "modernize", "optimize"] as const;

  return (
    <Section labelledBy="approach-title">
      <SectionHeading id="approach-title" title={t("title")} intro={t("intro")} />
      <ol className="mt-10 grid gap-6 lg:grid-cols-3">
        {steps.map((step, index) => (
          <li key={step} className="relative flex flex-col gap-3 rounded-xl border-t-4 border-blue bg-gray-light p-6">
            <span aria-hidden="true" className="text-sm font-bold text-blue">
              {String(index + 1).padStart(2, "0")}
            </span>
            <h3 className="text-2xl font-bold">{t(`steps.${step}.title`)}</h3>
            <p className="font-medium text-blue">{t(`steps.${step}.keywords`)}</p>
            <p>{t(`steps.${step}.body`)}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}

/** Services (section 7): the four service cards. */
export async function ServicesSection() {
  const t = await getTranslations("home.services");
  const nav = await getTranslations("nav");

  return (
    <Section tone="gray" labelledBy="services-title">
      <SectionHeading id="services-title" tone="gray" eyebrow={nav("services")} title={t("title")} intro={t("intro")} />
      <ul className="mt-10 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
        {serviceLinks.map((service) => (
          <li key={service.key}>
            <ServiceCard serviceKey={service.key} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** Industry solutions (section 8): e-commerce and service businesses. */
export async function SolutionsSection() {
  const t = await getTranslations("home.solutions");
  const nav = await getTranslations("nav");

  return (
    <Section labelledBy="solutions-title">
      <SectionHeading id="solutions-title" eyebrow={nav("solutions")} title={t("title")} intro={t("intro")} />
      <ul className="mt-10 grid gap-6 md:grid-cols-2">
        {solutionLinks.map((solution) => (
          <li key={solution.key}>
            <SolutionCard solutionKey={solution.key} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

/**
 * Selected work (section 9): the first three published projects, each with its label.
 * The homepage must not fail when the database is unavailable: the section shows its
 * empty state instead, and the error is logged.
 */
export async function WorkSection({ locale }: { locale: Locale }) {
  const t = await getTranslations("home.work");
  const cta = await getTranslations("cta");

  let projects: CaseStudySummary[] = [];
  try {
    projects = (await listCaseStudies(locale)).slice(0, 3);
  } catch (error) {
    logger.error({ err: error }, "homepage: could not load case studies");
  }

  return (
    <Section tone="gray" labelledBy="work-title">
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <SectionHeading id="work-title" tone="gray" title={t("title")} intro={t("intro")} />
        {projects.length > 0 ? (
          <Link
            href="/work"
            className="inline-flex min-h-11 shrink-0 items-center gap-2 font-medium text-blue underline-offset-4 hover:underline"
          >
            {cta("viewAllWork")}
            <ArrowForwardIcon />
          </Link>
        ) : null}
      </div>
      {projects.length > 0 ? (
        <ul className="mt-10 grid gap-6 md:grid-cols-3">
          {projects.map((project) => (
            <li key={project.slug}>
              <CaseStudyCard caseStudy={project} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-10">{t("empty")}</p>
      )}
    </Section>
  );
}

/** Why Keep Track (section 11): four value propositions and the supporting statement. */
export async function WhySection() {
  const t = await getTranslations("home.why");
  const items = ["assessment", "evidence", "design", "continuous"] as const;

  return (
    <Section tone="navy" labelledBy="why-title">
      <SectionHeading id="why-title" tone="navy" title={t("title")} intro={t("statement")} />
      <ul className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((key) => (
          <li key={key} className="flex flex-col gap-2 border-s-2 border-cyan ps-4">
            <h3 className="text-lg font-bold">{t(`items.${key}.title`)}</h3>
            <p className="text-gray-light">{t(`items.${key}.body`)}</p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** FAQ (section 12). Native <details> elements: keyboard and screen reader friendly without JavaScript. */
export async function FaqSection() {
  const t = await getTranslations("home.faq");
  const items = ["modernization", "difference", "existing", "duration", "maintenance", "assessment", "countries"] as const;

  return (
    <Section labelledBy="faq-title">
      <SectionHeading id="faq-title" title={t("title")} />
      <div className="mt-10 flex max-w-3xl flex-col divide-y divide-gray-light border-y border-gray-light">
        {items.map((key) => (
          <details key={key} className="group py-2">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-2 text-lg font-semibold [&::-webkit-details-marker]:hidden">
              <span>{t(`items.${key}.question`)}</span>
              <span aria-hidden="true" className="text-2xl text-blue transition-transform group-open:rotate-45">
                +
              </span>
            </summary>
            <p className="pb-4 text-slate">{t(`items.${key}.answer`)}</p>
          </details>
        ))}
      </div>
    </Section>
  );
}
