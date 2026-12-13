/** Audit module: append-only record of important actions (docs/SECURITY.md section 11). */
export { type AuditAction, type AuditEntry, listAuditEntries, recordAudit } from "./service";
