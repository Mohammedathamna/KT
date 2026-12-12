import { getTranslations } from "next-intl/server";

/**
 * Product preview in the hero: what an assessment summary looks like. Every value is
 * illustrative demo data and says so on the card itself (homepage specification section 4).
 */
const demoScores = [
  { key: "performance", score: 58 },
  { key: "seo", score: 74 },
  { key: "accessibility", score: 67 },
  { key: "mobile", score: 52 },
  { key: "technical", score: 63 },
] as const;

const demoOverall = 62;

export async function AssessmentPreview() {
  const t = await getTranslations("home.preview");
  const labels = await getTranslations("labels");

  return (
    <figure className="w-full max-w-lg justify-self-center rounded-2xl bg-white p-6 text-navy shadow-2xl lg:justify-self-end">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="inline-flex w-fit rounded-full bg-cyan px-3 py-1 text-xs font-semibold text-navy">
            {labels("illustrative")}
          </span>
          <p className="text-lg font-bold">{t("title")}</p>
          <p dir="ltr" className="text-sm text-slate rtl:text-end">
            {t("site")}
          </p>
        </div>
        <div className="flex flex-col items-center rounded-xl bg-navy px-4 py-3 text-white">
          <span className="text-3xl font-bold">{demoOverall}</span>
          <span className="text-xs text-gray-light">{t("overall")}</span>
        </div>
      </div>
      <dl className="mt-6 flex flex-col gap-3">
        {demoScores.map(({ key, score }) => (
          // One group per score: <dt> and <dd> must be direct children of the group (valid <dl>).
          <div key={key} className="grid grid-cols-[1fr_auto] gap-x-2 gap-y-1 text-sm">
            <dt>{t(key)}</dt>
            <dd className="font-semibold">{score}</dd>
            <dd aria-hidden="true" className="col-span-2 h-2 rounded-full bg-gray-light">
              <div className="h-2 rounded-full bg-blue" style={{ width: `${score}%` }} />
            </dd>
          </div>
        ))}
      </dl>
      <figcaption className="mt-5 border-t border-gray-light pt-4 text-xs text-slate">{t("note")}</figcaption>
    </figure>
  );
}
