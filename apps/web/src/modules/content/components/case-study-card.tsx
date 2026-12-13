import { getTranslations } from "next-intl/server";
import { ArrowForwardIcon, Card } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import type { CaseStudySummary } from "../service";
import { ContentLabel } from "./content-label";

/** A project in Our Work: type, label, title, summary and a link to the project. */
export async function CaseStudyCard({ caseStudy, headingLevel = "h3" }: { caseStudy: CaseStudySummary; headingLevel?: "h2" | "h3" }) {
  const cta = await getTranslations("cta");
  const Heading = headingLevel;

  return (
    <Card className="h-full">
      <div className="flex flex-wrap items-center gap-2">
        {caseStudy.label ? <ContentLabel label={caseStudy.label} /> : null}
        <p className="text-sm font-medium text-slate">{caseStudy.projectType}</p>
      </div>
      <Heading className="text-xl font-bold">{caseStudy.title}</Heading>
      <p className="text-slate">{caseStudy.summary}</p>
      <Link
        href={`/work/${caseStudy.slug}`}
        className="mt-auto inline-flex min-h-11 items-center gap-2 font-medium text-blue underline-offset-4 hover:underline"
      >
        {cta.rich("learnMoreAbout", {
          name: caseStudy.title,
          // The name is read by screen readers and search engines; sighted users see it on the card.
          hidden: (chunks) => <span className="sr-only">{chunks}</span>,
        })}
        <ArrowForwardIcon />
      </Link>
    </Card>
  );
}
