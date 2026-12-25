import { useFormatter, useTranslations } from "next-intl";
import { Alert, Card, LocalTime } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { isFinished } from "../rules";
import type { PublicAssessment } from "../service";
import { AutoRefresh } from "./auto-refresh";
import { ReportRequestForm } from "./report-request-form";

const categoryOrder = ["PERFORMANCE", "SEO", "ACCESSIBILITY", "MOBILE", "TECHNICAL_QUALITY"] as const;
const knownChecks = ["pagespeed", "html", "links", "technology", "security_headers"] as const;
// Notes the service may add to the limitations (apps/assessment-service/app/pipeline/run.py).
const knownNotes = ["scanner_refused", "html_truncated", "psi_budget_exhausted", "links_partial"] as const;
const knownFailures = ["URL_INVALID", "URL_BLOCKED", "DNS_NO_ADDRESS", "UNREACHABLE", "TIMEOUT", "TLS_ERROR", "TOO_MANY_REDIRECTS", "NOT_HTML", "OPTED_OUT"] as const;
type KnownFailure = (typeof knownFailures)[number];

/** Score bands for the colour and the short word next to a number (decision 0012, item 8). */
function band(score: number): "good" | "fair" | "poor" {
  if (score >= 80) return "good";
  if (score >= 50) return "fair";
  return "poor";
}

// Navy text on light backgrounds (approved pairs); the band is also written out, never colour alone.
const bandClasses = {
  good: "border-blue",
  fair: "border-slate",
  poor: "border-error",
} as const;

interface AssessmentStatusProps {
  assessment: PublicAssessment;
  /** The visitor's access token, from the page's address. */
  token: string;
  turnstileSiteKey?: string | undefined;
  nonce?: string | undefined;
}

/**
 * The visitor's status and results page content: live status, then the scores, what was and
 * was not checked, and the request for the full report (decision 0017).
 */
export function AssessmentStatus({ assessment, token, turnstileSiteKey, nonce }: AssessmentStatusProps) {
  const t = useTranslations("assessmentStatus");
  const format = useFormatter();
  const finished = isFinished(assessment.status);
  const site = assessment.website.host;
  const { measuredAt } = assessment;

  if (!finished) {
    return (
      <Card>
        <AutoRefresh />
        <div role="status" aria-live="polite" className="flex flex-col gap-2">
          <h2 className="text-xl font-bold">{t(assessment.status === "RUNNING" ? "running.title" : "queued.title", { site })}</h2>
          <p className="text-slate">{t("running.body")}</p>
          <p className="text-sm text-slate">{t("running.keepLink")}</p>
        </div>
      </Card>
    );
  }

  if (assessment.status === "FAILED" || assessment.status === "CANCELLED") {
    const code = assessment.failureCode ?? "";
    const reason = (knownFailures as readonly string[]).includes(code) ? (code as KnownFailure) : "OTHER";
    return (
      <Alert tone="error">
        <p className="font-bold">{t("failed.title", { site })}</p>
        <p className="mt-1">{t(`failed.reasons.${reason}`)}</p>
        <p className="mt-1">
          {t.rich("failed.next", {
            retry: (chunks) => (
              <Link href="/assessment" className="font-medium text-blue underline underline-offset-4">
                {chunks}
              </Link>
            ),
            contact: (chunks) => (
              <Link href="/contact" className="font-medium text-blue underline underline-offset-4">
                {chunks}
              </Link>
            ),
          })}
        </p>
      </Alert>
    );
  }

  const categories = categoryOrder.map(
    (category) => assessment.categories.find((item) => item.category === category) ?? { category, score: null, status: "UNAVAILABLE", weight: 0 },
  );
  const limitations = (assessment.limitations ?? {}) as { checked?: string[]; unavailable?: string[]; notes?: string[] };
  const checked = (limitations.checked ?? []).filter((item): item is (typeof knownChecks)[number] => (knownChecks as readonly string[]).includes(item));
  const unavailable = (limitations.unavailable ?? []).filter((item): item is (typeof knownChecks)[number] =>
    (knownChecks as readonly string[]).includes(item),
  );
  const notes = (limitations.notes ?? []).filter((item): item is (typeof knownNotes)[number] => (knownNotes as readonly string[]).includes(item));

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <div className="flex flex-wrap items-center gap-6">
          {assessment.overallScore !== null ? (
            <p
              className={cn(
                "flex size-28 shrink-0 flex-col items-center justify-center rounded-full border-4 bg-gray-light text-navy",
                bandClasses[band(assessment.overallScore)],
              )}
            >
              <span className="text-4xl font-bold tabular-nums">{format.number(assessment.overallScore)}</span>
              <span className="text-xs">{t("outOf")}</span>
              <span className="text-xs font-medium">{t(`bands.${band(assessment.overallScore)}`)}</span>
            </p>
          ) : null}
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 className="text-xl font-bold">{t("scored.title", { site })}</h2>
            {measuredAt ? (
              <p className="text-sm text-slate">{t.rich("scored.measuredAt", { date: () => <LocalTime iso={measuredAt.toISOString()} length="long" /> })}</p>
            ) : null}
            {assessment.isPartial ? <p className="text-sm text-slate">{t("scored.partial")}</p> : null}
            <p className="text-sm text-slate">{t("scored.notACertificate")}</p>
          </div>
        </div>
      </Card>

      <section aria-labelledby="category-scores">
        <h2 id="category-scores" className="mb-3 text-lg font-bold">
          {t("categoriesTitle")}
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((item) => (
            <li key={item.category}>
              <Card className="h-full">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-bold">{t(`categories.${item.category}.name`)}</h3>
                  {item.score !== null ? (
                    <span className={cn("flex shrink-0 flex-col items-end rounded-md border-s-4 bg-gray-light px-2 py-0.5 text-navy", bandClasses[band(item.score)])}>
                      <span className="text-lg font-bold tabular-nums">
                        {format.number(item.score)}
                        <span className="sr-only"> {t("outOf")}</span>
                      </span>
                      <span className="text-xs">{t(`bands.${band(item.score)}`)}</span>
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-md bg-gray-light px-2 py-0.5 text-sm text-navy">{t("unavailable")}</span>
                  )}
                </div>
                <p className="text-sm text-slate">{t(`categories.${item.category}.about`)}</p>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <Card>
        <h2 className="text-lg font-bold">{t("limitations.title")}</h2>
        {checked.length > 0 ? (
          <p className="text-sm text-slate">
            {t("limitations.checked")} {format.list(checked.map((item) => t(`checks.${item}`)), { type: "conjunction" })}
          </p>
        ) : null}
        {unavailable.length > 0 ? (
          <p className="text-sm text-slate">
            {t("limitations.unavailable")} {format.list(unavailable.map((item) => t(`checks.${item}`)), { type: "conjunction" })}
          </p>
        ) : null}
        {notes.map((note) => (
          <p key={note} className="text-sm text-slate">
            {t(`limitations.notes.${note}`)}
          </p>
        ))}
        <p className="text-sm text-slate">{t("limitations.always")}</p>
      </Card>

      <section id="full-report" aria-labelledby="full-report-title" className="scroll-mt-24">
        {assessment.reportRequested ? (
          <Alert tone="info">
            <h2 id="full-report-title" className="font-bold">
              {t("reportComing.title")}
            </h2>
            <p className="mt-1">{t("reportComing.body")}</p>
          </Alert>
        ) : (
          <Card>
            <h2 id="full-report-title" className="text-xl font-bold">
              {t("reportOffer.title")}
            </h2>
            <p className="text-slate">{t("reportOffer.body")}</p>
            <ReportRequestForm token={token} turnstileSiteKey={turnstileSiteKey} nonce={nonce} />
            <p className="text-sm text-slate">{t("reportOffer.retention")}</p>
          </Card>
        )}
      </section>
    </div>
  );
}
