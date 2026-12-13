import { getTranslations } from "next-intl/server";
import { solutionLinks } from "@/components/layout/nav-items";
import { ArrowForwardIcon, Card } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { CheckList } from "./check-list";

export type SolutionKey = (typeof solutionLinks)[number]["key"];

/** Focus areas per solution, in display order (homepage specification section 8). */
export const solutionFocusKeys = {
  ecommerce: ["storefront", "discovery", "checkout", "performance", "mobile"],
  serviceBusinesses: ["corporate", "presentation", "leads", "mobile", "maintenance"],
} as const satisfies Record<SolutionKey, readonly string[]>;

/** An industry solution: name, summary, focus areas and a link to its page. */
export async function SolutionCard({ solutionKey }: { solutionKey: SolutionKey }) {
  const names = await getTranslations("solutions");
  const t = await getTranslations(`solutionContent.${solutionKey}`);
  const cta = await getTranslations("cta");
  const href = solutionLinks.find((link) => link.key === solutionKey)?.href ?? "/solutions";
  const name = names(solutionKey);
  const focus = solutionFocusKeys[solutionKey].map((key) => t(`focus.${key}`));

  return (
    <Card className="h-full">
      <h3 className="text-2xl font-bold">{name}</h3>
      <p className="text-slate">{t("summary")}</p>
      <CheckList items={focus} />
      <Link
        href={href}
        className="mt-auto inline-flex min-h-11 items-center gap-2 font-medium text-blue underline-offset-4 hover:underline"
      >
        {cta.rich("learnMoreAbout", {
          name: name,
          // The name is read by screen readers and search engines; sighted users see it on the card.
          hidden: (chunks) => <span className="sr-only">{chunks}</span>,
        })}
        <ArrowForwardIcon />
      </Link>
    </Card>
  );
}
