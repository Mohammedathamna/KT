/**
 * Content module: case studies (Our Work) and insights (docs/DATABASE.md 4.6).
 * M2: read-only public access to published content. M5: management in the admin (decision 0014).
 */
export { type CaseStudyLabel, caseStudyLabel } from "./rules";
export type { MeasuredOutcome } from "./schemas";
export { type ServiceCopy, type ServiceKey, serviceKeys } from "./service-copy";
export {
  type CaseStudyDetail,
  type CaseStudySummary,
  getCaseStudy,
  getServiceCopy,
  getInsight,
  type InsightDetail,
  type InsightSummary,
  listCaseStudies,
  listInsights,
  listSitemapContent,
  type LocalizedSlugs,
  type SitemapContent,
} from "./service";
export { getCaseStudyForEdit, getInsightForEdit, getServiceForEdit, listContentForAdmin } from "./admin";
export { caseStudyValues, insightValues, serviceValues } from "./admin-form";
export { CaseStudyForm, InsightForm, ServiceForm } from "./components/admin-forms";
export { CaseStudyCard } from "./components/case-study-card";
export { ContentLabel } from "./components/content-label";
export { InsightCard } from "./components/insight-card";
