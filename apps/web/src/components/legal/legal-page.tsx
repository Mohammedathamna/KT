import { getFormatter, getTranslations } from "next-intl/server";
import { Container } from "@/components/ui";

/** Sections of each legal document, in display order (keys under legal.<document>.sections). */
const sectionKeys = {
  privacy: ["who", "collect", "cookies", "assessments", "sharing", "rights"],
  terms: ["use", "content", "assessments", "ip", "changes"],
  scanner: ["what", "does", "doesNot", "limits", "identify", "optOut"],
} as const;

export type LegalDocument = keyof typeof sectionKeys;

/** Date of the current wording of each document; change it whenever the text changes. */
const lastUpdated: Record<LegalDocument, Date> = {
  privacy: new Date("2026-12-25T00:00:00Z"),
  terms: new Date("2026-12-12T00:00:00Z"),
  scanner: new Date("2026-12-14T00:00:00Z"),
};

/**
 * Privacy Policy, Terms of Service and the scanner page (linked from the scanner's user agent). The text is a draft and says so on the page until it
 * has been reviewed by a legal advisor for each target country (docs/SECURITY.md section 12).
 */
export async function LegalPage({ document }: { document: LegalDocument }) {
  const t = await getTranslations(`legal.${document}`);
  const legal = await getTranslations("legal");
  const format = await getFormatter();

  return (
    <Container className="py-16 lg:py-20">
      <article className="mx-auto flex max-w-3xl flex-col gap-8">
        <header className="flex flex-col gap-3">
          <h1 className="text-4xl font-bold tracking-tight">{t("title")}</h1>
          <p className="text-slate">{legal("lastUpdated", { date: format.dateTime(lastUpdated[document], { dateStyle: "long" }) })}</p>
          <p role="note" className="rounded-lg border-s-4 border-blue bg-gray-light p-4 font-medium">
            {legal("draftNotice")}
          </p>
        </header>
        {sectionKeys[document].map((key) => (
          <section key={key} aria-labelledby={`legal-${key}`} className="flex flex-col gap-2">
            <h2 id={`legal-${key}`} className="text-2xl font-bold">
              {t(`sections.${key}.title`)}
            </h2>
            <p className="text-lg text-pretty">{t(`sections.${key}.body`)}</p>
          </section>
        ))}
      </article>
    </Container>
  );
}
