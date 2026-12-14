import { z } from "zod";
import { type AdminActor, assertPermission } from "@/modules/identity";
import { countAssessmentsSince, findAssessmentDetail, findAssessments, findLeadAssessments } from "./repository";
import type { AssessmentListQuery } from "./schemas";

/** Admin views of assessments. Every function checks the actor's permission first. */

export async function listAssessments(actor: AdminActor, query: AssessmentListQuery) {
  assertPermission(actor, "assessments.read");
  return findAssessments(query);
}

export async function getAssessmentDetail(actor: AdminActor, assessmentId: string) {
  assertPermission(actor, "assessments.read");
  if (!z.uuid().safeParse(assessmentId).success) return null;
  return findAssessmentDetail(assessmentId);
}

export async function getLeadAssessments(actor: AdminActor, leadId: string) {
  assertPermission(actor, "assessments.read");
  return findLeadAssessments(leadId);
}

/** Assessments of the last seven days by status (admin overview, decision 0015). */
export async function getRecentAssessmentCounts(actor: AdminActor, now = new Date()) {
  assertPermission(actor, "assessments.read");
  return countAssessmentsSince(new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000));
}
