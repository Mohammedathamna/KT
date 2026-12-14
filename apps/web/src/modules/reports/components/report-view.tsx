import { getFormatter, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { ReportContent } from "../schemas";

/** A finding as the report shows it next to an issue: its title, severity and measured evidence. */
export interface ReportFinding {
  id: string;
  category: string;
  severity: string;
  title: unknown;
  evidence?: unknown;
}

export interface ReportViewProps {
  locale: "en" | "ar";
  host: string;
  measuredAt: Date | null;
  overallScore: number | null;
  isPartial: boolean;
  categories: { category: string; score: number | null; status: string }[];
  limitations: { checked?: string[]; unavailable?: string[] };
  findings: ReportFinding[];
  content: ReportContent;
  /** Shown under the title, for example the link's expiry on the public page. */
  note?: ReactNode;
}

const categoryOrder = ["PERFORMANCE", "SEO", "ACCESSIBILITY", "MOBILE", "TECHNICAL_QUALITY"] as const;
const knownChecks = ["pagespeed", "html", "links", "technology", "security_headers"] as const;

function evidenceEntries(evidence: unknown): [string, string][] {
  if (!evidence || typeof evidence !== "object" || Array.isArray(evidence)) return [];
  return Object.entries(evidence as Record<string, unknown>)
    .filter(([, value]) => ["string", "number", "boolean"].includes(typeof value) || Array.isArray(value))
    .slice(0, 6)
    .map(([key, value]) => [key, (Array.isArray(value) ? value.slice(0, 5).join(", ") : String(value)).slice(0, 200)]);
}

/**
 * The report itself (decision 0013): used on the visitor's page and in the team's review.
 * Every issue lists the findings it rests on, with severity and evidence; suggestions are
 * marked as unverified; limitations are always shown. Styled for screen and for print.
 * A server component: headings, dates and numbers follow the report's language.
 */
export async function ReportView({ locale, host, measuredAt, overallScore, isPartial, categories, limitations, findings, content, note }: ReportViewProps) {
  // Always the report's own language, also inside the admin (whose language may differ).
  const t = await getTranslations({ locale, namespace: "report" });
  const format = await getFormatter({ locale });
  const byId = new Map(findings.map((finding) => [finding.id, finding]));
  const title = (finding: ReportFinding) => {
    const text = (finding.title ?? {}) as { en?: string; ar?: string };
    return text[locale] ?? text.en ?? "";
  };
  const scores = categoryOrder.map((category) => categories.find((entry) => entry.category === category) ?? { category, score: null, status: "UNAVAILABLE" });
  const checked = (limitations.checked ?? []).filter((item): item is (typeof knownChecks)[number] => (knownChecks as readonly string[]).includes(item));
  const unavailable = (limitations.unavailable ?? []).filter((item): item is (typeof knownChecks)[number] =>
    (knownChecks as readonly string[]).includes(item),
  );

  const Evidence = ({ ids }: { ids: string[] }) => (
    <div className="mt-2 text-sm">
      <p className="font-medium">{t("evidence", { count: ids.length })}</p>
      <ul className="mt-1 flex flex-col gap-2">
        {ids.map((id) => {
          const finding = byId.get(id);
          if (!finding) return null;
          const entries = evidenceEntries(finding.evidence);
          return (
            <li key={id} className="rounded-md bg-white p-2 text-navy ring-1 ring-gray-light">
              <span className="font-medium">{title(finding)}</span> <span>· {t(`severities.${finding.severity as "HIGH"}`)}</span>
              {entries.length > 0 ? (
                <dl dir="ltr" className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 text-xs">
                  {entries.map(([key, value]) => (
                    <div key={key} className="contents">
                      <dt className="font-mono">{key}</dt>
                      <dd className="min-w-0 break-words">{value}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );

  return (
    <article className="flex flex-col gap-8 text-navy" lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
      <header className="flex flex-col gap-2 border-b border-gray-light pb-6">
        <p className="text-sm font-semibold tracking-wide text-blue uppercase">{t("eyebrow")}</p>
        <h1 id="report-title" className="text-3xl font-bold">
          {t("title")} <bdi dir="ltr">{host}</bdi>
        </h1>
        {measuredAt ? <p className="text-sm">{t("measuredAt", { date: format.dateTime(measuredAt, { dateStyle: "long" }) })}</p> : null}
        {note}
      </header>

      <section aria-labelledby="report-scores" className="flex flex-col gap-4">
        <h2 id="report-scores" className="text-xl font-bold">
          {t("scoresTitle")}
        </h2>
        <p>
          {t("overall")}: <strong className="text-2xl tabular-nums">{overallScore ?? "—"}</strong> {t("outOf")}
          {isPartial ? <span className="ms-2">({t("partial")})</span> : null}
        </p>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5 print:grid-cols-5">
          {scores.map((entry) => (
            <li key={entry.category} className="flex flex-col rounded-lg border border-gray-light p-3 break-inside-avoid">
              <span className="text-sm">{t(`categories.${entry.category as "SEO"}`)}</span>
              <span className="text-xl font-bold tabular-nums">{entry.status === "MEASURED" ? entry.score : t("notMeasured")}</span>
            </li>
          ))}
        </ul>
        <p className="text-sm">{t("notACertificate")}</p>
      </section>

      <section aria-labelledby="report-summary" className="flex flex-col gap-2">
        <h2 id="report-summary" className="text-xl font-bold">
          {t("summaryTitle")}
        </h2>
        <p className="whitespace-pre-line">{content.executiveSummary}</p>
      </section>

      {content.actions.length > 0 ? (
        <section aria-labelledby="report-actions" className="flex flex-col gap-4">
          <h2 id="report-actions" className="text-xl font-bold">
            {t("actionsTitle")}
          </h2>
          {(["now", "next", "later"] as const).map((timing) => {
            const actions = content.actions.filter((action) => action.timing === timing);
            if (actions.length === 0) return null;
            return (
              <div key={timing} className="flex flex-col gap-2">
                <h3 className="font-bold">{t(`timings.${timing}`)}</h3>
                <ol className="flex flex-col gap-3">
                  {actions.map((action, index) => (
                    <li key={index} className="rounded-lg border-s-4 border-blue bg-gray-light p-3 break-inside-avoid">
                      <p className="font-semibold">{action.title}</p>
                      <p className="whitespace-pre-line">{action.description}</p>
                      <Evidence ids={action.findingRefs} />
                    </li>
                  ))}
                </ol>
              </div>
            );
          })}
        </section>
      ) : null}

      {content.categories.map((entry) => (
        <section key={entry.category} aria-labelledby={`report-${entry.category}`} className="flex flex-col gap-3">
          <h2 id={`report-${entry.category}`} className="text-xl font-bold">
            {t(`categories.${entry.category}`)}
          </h2>
          <p className="whitespace-pre-line">{entry.summary}</p>
          {entry.issues.length > 0 ? (
            <ul className="flex flex-col gap-3">
              {entry.issues.map((issue, index) => (
                <li key={index} className="rounded-lg border border-gray-light p-4 break-inside-avoid">
                  <p className="font-semibold">
                    {issue.title}{" "}
                    <span className={cn("ms-1 rounded px-2 py-0.5 text-xs", issue.priority === "high" ? "bg-navy text-white" : "bg-gray-light")}>
                      {t(`priorities.${issue.priority}`)}
                    </span>
                  </p>
                  <p className="mt-1 whitespace-pre-line">{issue.explanation}</p>
                  <p className="mt-1 whitespace-pre-line">
                    <span className="font-medium">{t("impact")}: </span>
                    {issue.businessImpact}
                  </p>
                  <Evidence ids={issue.findingRefs} />
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ))}

      <section aria-labelledby="report-security" className="flex flex-col gap-3">
        <h2 id="report-security" className="text-xl font-bold">
          {t("securityTitle")}
        </h2>
        <p className="text-sm">{t("securityNote")}</p>
        <p className="whitespace-pre-line">{content.security.summary}</p>
        {content.security.observations.length > 0 ? (
          <ul className="flex flex-col gap-3">
            {content.security.observations.map((item, index) => (
              <li key={index} className="rounded-lg border border-gray-light p-4 break-inside-avoid">
                <p className="font-semibold">{item.title}</p>
                <p className="mt-1 whitespace-pre-line">{item.explanation}</p>
                <Evidence ids={item.findingRefs} />
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {content.suggestions.length > 0 ? (
        <section aria-labelledby="report-suggestions" className="flex flex-col gap-3">
          <h2 id="report-suggestions" className="text-xl font-bold">
            {t("suggestionsTitle")}
          </h2>
          <p className="text-sm">{t("suggestionsNote")}</p>
          <ul className="flex list-disc flex-col gap-2 ps-5">
            {content.suggestions.map((item, index) => (
              <li key={index}>
                <span className="font-semibold">{item.title}: </span>
                {item.description}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="report-limitations" className="flex flex-col gap-2 border-t border-gray-light pt-6 text-sm">
        <h2 id="report-limitations" className="text-lg font-bold">
          {t("limitationsTitle")}
        </h2>
        {checked.length > 0 ? <p>{t("checked", { list: format.list(checked.map((item) => t(`checks.${item}`)), { type: "conjunction" }) })}</p> : null}
        {unavailable.length > 0 ? (
          <p>{t("unavailable", { list: format.list(unavailable.map((item) => t(`checks.${item}`)), { type: "conjunction" }) })}</p>
        ) : null}
        <p>{t("limitationsAlways")}</p>
        <p>{t("aiNote")}</p>
      </section>
    </article>
  );
}
