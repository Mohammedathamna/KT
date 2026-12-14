import { type Locale, orderedFindings, type ReportSource } from "./rules";
import type { ModelReport } from "./schemas";

/**
 * Built-in report writer without AI (decision 0013, item 8): used when ANTHROPIC_API_KEY is not
 * set (local development and CI). Same structure as a Claude report, written from the findings'
 * own catalog texts with fixed sentences. Deterministic: the same assessment gives the same report.
 */

const text = {
  en: {
    summary: (host: string, score: number | null, partial: boolean) =>
      `${host} received an overall score of ${score ?? "-"} out of 100${partial ? " (partial: some categories could not be measured)" : ""}. ` +
      `This report lists what the automated assessment found, ordered by importance, with a plan of what to do first. The score is a weighted summary, not a certificate.`,
    category: (name: string, score: number | null, count: number) =>
      `${name} scored ${score ?? "-"} out of 100. ${count === 0 ? "The assessment found no issues in this category." : `The assessment found ${count} point${count === 1 ? "" : "s"} to look at.`}`,
    impact: {
      PERFORMANCE: "Slow pages make visitors wait and some leave before the page loads.",
      SEO: "Search engines may show the page less well, so fewer people find it.",
      ACCESSIBILITY: "Some visitors, including people with disabilities, may find the page hard to use.",
      MOBILE: "Visitors on phones may find the page hard to read or use.",
      TECHNICAL_QUALITY: "Technical problems can break visits, links or trust in the website.",
    } as Record<string, string>,
    security: (count: number) =>
      count === 0
        ? "The passive check of the homepage's security settings found nothing to report. This is not a security test."
        : `The passive check of the homepage's security settings found ${count} point${count === 1 ? "" : "s"} worth reviewing. This is not a security test.`,
    fix: "Fix: ",
  },
  ar: {
    summary: (host: string, score: number | null, partial: boolean) =>
      `حصل الموقع ${host} على درجة إجمالية ${score ?? "-"} من 100${partial ? " (درجة جزئية: تعذّر قياس بعض الفئات)" : ""}. ` +
      `يعرض هذا التقرير ما وجده الفحص الآلي مرتّبًا حسب الأهمية، مع خطة لما يجب البدء به. الدرجة ملخص مرجَّح وليست شهادة.`,
    category: (name: string, score: number | null, count: number) =>
      `حصلت فئة ${name} على ${score ?? "-"} من 100. ${count === 0 ? "لم يجد الفحص ملاحظات في هذه الفئة." : `وجد الفحص ${count} ${count === 1 ? "ملاحظة" : "ملاحظات"} تستحق المراجعة.`}`,
    impact: {
      PERFORMANCE: "الصفحات البطيئة تجعل الزوار ينتظرون، وقد يغادر بعضهم قبل اكتمال التحميل.",
      SEO: "قد تعرض محركات البحث الصفحة بشكل أضعف، فيصل إليها عدد أقل من الناس.",
      ACCESSIBILITY: "قد يجد بعض الزوار، ومنهم الأشخاص ذوو الإعاقة، صعوبة في استخدام الصفحة.",
      MOBILE: "قد يجد زوار الجوال صعوبة في قراءة الصفحة أو استخدامها.",
      TECHNICAL_QUALITY: "المشكلات التقنية قد تعطّل الزيارات أو الروابط أو تُضعف الثقة بالموقع.",
    } as Record<string, string>,
    security: (count: number) =>
      count === 0
        ? "لم يجد الفحص غير التدخلي لإعدادات الأمان في الصفحة الرئيسية ما يستدعي الذكر. هذا ليس اختبارًا أمنيًا."
        : `وجد الفحص غير التدخلي لإعدادات الأمان في الصفحة الرئيسية ${count} ${count === 1 ? "ملاحظة" : "ملاحظات"} تستحق المراجعة. هذا ليس اختبارًا أمنيًا.`,
    fix: "المعالجة: ",
  },
} as const;

const categoryNames: Record<Locale, Record<string, string>> = {
  en: { PERFORMANCE: "Performance", SEO: "SEO", ACCESSIBILITY: "Accessibility", MOBILE: "Mobile experience", TECHNICAL_QUALITY: "Technical quality" },
  ar: {
    PERFORMANCE: "الأداء",
    SEO: "تحسين الظهور في محركات البحث",
    ACCESSIBILITY: "سهولة الوصول",
    MOBILE: "تجربة الجوال",
    TECHNICAL_QUALITY: "الجودة التقنية",
  },
};

const priorityFor = (severity: string) => (severity === "CRITICAL" || severity === "HIGH" ? "high" : severity === "MEDIUM" ? "medium" : "low");
const timingFor = (severity: string) => (severity === "CRITICAL" || severity === "HIGH" ? "now" : severity === "MEDIUM" ? "next" : "later");

export function writeWithTemplate(source: ReportSource): ModelReport {
  const t = text[source.locale];
  const pick = (value: unknown) => {
    const bilingual = (value ?? {}) as { en?: string; ar?: string };
    return bilingual[source.locale] ?? bilingual.en ?? "";
  };
  const findings = orderedFindings(source);
  const measured = source.categories.filter((entry) => entry.status === "MEASURED");
  const scoredFindings = findings.filter((finding) => finding.category !== "SECURITY" && finding.category !== "TECHNOLOGY" && finding.severity !== "INFO");
  const security = findings.filter((finding) => finding.category === "SECURITY");

  return {
    executiveSummary: t.summary(source.host, source.overallScore, source.isPartial),
    categories: measured.map((entry) => {
      const issues = scoredFindings.filter((finding) => finding.category === entry.category).slice(0, 10);
      return {
        category: entry.category as ModelReport["categories"][number]["category"],
        summary: t.category(categoryNames[source.locale][entry.category] ?? entry.category, entry.score, issues.length),
        issues: issues.map((finding) => ({
          title: pick(finding.title),
          explanation: pick(finding.description),
          businessImpact: t.impact[finding.category] ?? "",
          priority: priorityFor(finding.severity),
          findingRefs: [finding.ref],
        })),
      };
    }),
    security: {
      summary: t.security(security.length),
      observations: security.slice(0, 10).map((finding) => ({ title: pick(finding.title), explanation: pick(finding.description), findingRefs: [finding.ref] })),
    },
    actions: scoredFindings
      .filter((finding) => measured.some((entry) => entry.category === finding.category))
      .slice(0, 15)
      .map((finding) => ({
        title: `${t.fix}${pick(finding.title)}`.slice(0, 160),
        description: pick(finding.description),
        timing: timingFor(finding.severity),
        findingRefs: [finding.ref],
      })),
    suggestions: [],
  };
}
