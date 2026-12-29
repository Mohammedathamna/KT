import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import type { DbClient } from "@/lib/db-types";
import type { RequestContext } from "@/lib/request-context";

/**
 * Append-only audit log (docs/DATABASE.md 4.7, docs/SECURITY.md section 11).
 * Callers pass the transaction of the change they record, so the change and its
 * audit entry are saved together or not at all. Metadata never contains secrets
 * or contact details: identifiers and before/after values only.
 */

export type AuditAction =
  | "user.signed_in"
  | "user.two_factor_enabled"
  | "lead.created"
  | "lead.status_changed"
  | "lead.assigned"
  | "lead.follow_up_changed"
  | "assessment.requested"
  | "assessment.report_requested"
  | "assessment.unclaimed_deleted"
  | "assessment.result_stored"
  | "assessment.failed"
  | "report.generated"
  | "report.failed"
  | "report.edited"
  | "report.regenerated"
  | "report.approved"
  | "report.sent"
  | "report.send_failed"
  | "report.retried"
  | "report.link_revoked"
  | "content.created"
  | "content.updated"
  | "proposal.created"
  | "proposal.updated"
  | "proposal.status_changed"
  | "lead.converted"
  | "organization.created"
  | "ownership.changed"
  | "project.created"
  | "project.updated"
  | "project.milestone_added"
  | "project.milestone_updated"
  | "project.task_added"
  | "project.task_updated"
  | "project.deliverable_added"
  | "project.deliverable_removed"
  | "scan_opt_out.added"
  | "scan_opt_out.removed";

export interface AuditEntry {
  /** Null for system actions (for example a lead created by a public form). */
  actorId: string | null;
  action: AuditAction;
  targetType:
    | "User"
    | "Lead"
    | "Website"
    | "Assessment"
    | "Report"
    | "CaseStudy"
    | "InsightPost"
    | "Service"
    | "Proposal"
    | "Organization"
    | "Project"
    | "ScanOptOut";
  targetId: string | null;
  metadata?: Prisma.InputJsonObject;
  context?: RequestContext;
}

export async function recordAudit(entry: AuditEntry, db: DbClient = getDb()): Promise<void> {
  await db.auditLog.create({
    data: {
      actorId: entry.actorId,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      metadata: entry.metadata ?? {},
      ip: entry.context?.ip ?? null,
      userAgent: entry.context?.userAgent ?? null,
    },
  });
}

/** Audit entries about one record, newest first (admin history views). */
export function listAuditEntries(targetType: AuditEntry["targetType"], targetId: string, take = 50) {
  return getDb().auditLog.findMany({
    where: { targetType, targetId },
    orderBy: { createdAt: "desc" },
    take,
    select: { id: true, action: true, actorId: true, metadata: true, createdAt: true },
  });
}
