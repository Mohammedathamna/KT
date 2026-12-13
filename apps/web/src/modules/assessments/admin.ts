import { type AdminActor, assertPermission } from "@/modules/identity";
import { findAssessmentDetail, findAssessments, findLeadAssessments } from "./repository";
import type { AssessmentListQuery } from "./schemas";

/** Admin views of assessments. Every function checks the actor's permission first. */

export async function listAssessments(actor: AdminActor, query: AssessmentListQuery) {
  assertPermission(actor, "assessments.read");
  return findAssessments(query);
}

export async function getAssessmentDetail(actor: AdminActor, assessmentId: string) {
  assertPermission(actor, "assessments.read");
  if (!/^[0-9a-f-]{36}$/i.test(assessmentId)) return null;
  return findAssessmentDetail(assessmentId);
}

export async function getLeadAssessments(actor: AdminActor, leadId: string) {
  assertPermission(actor, "assessments.read");
  return findLeadAssessments(leadId);
}
