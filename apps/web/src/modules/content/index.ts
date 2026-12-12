/**
 * Content module: case studies (Our Work) and insights (docs/DATABASE.md 4.6).
 * M2: read-only public access to published content. M5: management in the admin.
 */
export { type CaseStudyLabel, caseStudyLabel } from "./rules";
export type { MeasuredOutcome } from "./schemas";
export {
  type CaseStudyDetail,
  type CaseStudySummary,
  getCaseStudy,
  getInsight,
  type InsightDetail,
  type InsightSummary,
  listCaseStudies,
  listInsights,
  listSitemapContent,
  type LocalizedSlugs,
  type SitemapContent,
} from "./service";
export { CaseStudyCard } from "./components/case-study-card";
export { ContentLabel } from "./components/content-label";
export { InsightCard } from "./components/insight-card";
