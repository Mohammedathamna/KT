import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowForwardIcon, Card } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import type { InsightSummary } from "../service";

/** An article in Insights: date, title, summary and a link. */
export async function InsightCard({ insight }: { insight: InsightSummary }) {
  const t = await getTranslations("insights");
  const cta = await getTranslations("cta");
  const format = await getFormatter();

  return (
    <Card className="h-full">
      <p className="text-sm text-slate">
        {t("published", { date: format.dateTime(insight.publishedAt, { dateStyle: "long" }) })}
      </p>
      <h2 className="text-xl font-bold">{insight.title}</h2>
      <p className="text-slate">{insight.summary}</p>
      <Link
        href={`/insights/${insight.slug}`}
        className="mt-auto inline-flex min-h-11 items-center gap-2 font-medium text-blue underline-offset-4 hover:underline"
      >
        {cta.rich("learnMoreAbout", {
          name: insight.title,
          // The name is read by screen readers and search engines; sighted users see it on the card.
          hidden: (chunks) => <span className="sr-only">{chunks}</span>,
        })}
        <ArrowForwardIcon />
      </Link>
    </Card>
  );
}
