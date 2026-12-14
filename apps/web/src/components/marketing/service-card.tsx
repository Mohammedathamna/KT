import { getLocale, getTranslations } from "next-intl/server";
import { serviceLinks } from "@/components/layout/nav-items";
import { ArrowForwardIcon, Card } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import { getServiceCopy } from "@/modules/content";
import { CheckList } from "./check-list";

export type ServiceKey = (typeof serviceLinks)[number]["key"];

/**
 * One of the four services (homepage specification section 7): title, summary, three
 * deliverables, link. The copy is edited in the admin (decision 0014).
 */
export async function ServiceCard({ serviceKey }: { serviceKey: ServiceKey }) {
  const locale = toLocale(await getLocale()) ?? "en";
  const copy = await getServiceCopy(locale, serviceKey);
  const cta = await getTranslations("cta");
  const href = serviceLinks.find((link) => link.key === serviceKey)?.href ?? "/services";
  const name = copy.title;

  return (
    <Card className="h-full">
      <h3 className="text-xl font-bold">{name}</h3>
      <p className="text-slate">{copy.summary}</p>
      <CheckList className="text-sm" items={[...copy.deliverables]} />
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
