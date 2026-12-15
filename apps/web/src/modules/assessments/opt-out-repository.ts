import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import type { RequestContext } from "@/lib/request-context";
import { recordAudit } from "@/modules/audit";
import { optOutCandidates } from "./rules";

/** Host opt-out list (SECURITY.md section 4). Every change is in the audit log. */

/** The stored entry that covers this host (the host itself or a parent domain), if any. */
export function findOptOutFor(host: string) {
  return getDb().scanOptOut.findFirst({ where: { host: { in: optOutCandidates(host) } }, select: { id: true, host: true } });
}

export function findOptOuts() {
  return getDb().scanOptOut.findMany({
    orderBy: { host: "asc" },
    select: { id: true, host: true, note: true, createdAt: true, createdBy: { select: { name: true } } },
  });
}

export async function addOptOut(host: string, note: string | null, actorId: string, context: RequestContext): Promise<"added" | "exists"> {
  try {
    return await getDb().$transaction(async (tx) => {
      const entry = await tx.scanOptOut.create({ data: { host, note, createdById: actorId }, select: { id: true } });
      await recordAudit({ actorId, action: "scan_opt_out.added", targetType: "ScanOptOut", targetId: entry.id, metadata: { host }, context }, tx);
      return "added" as const;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return "exists";
    throw error;
  }
}

export async function removeOptOut(id: string, actorId: string, context: RequestContext): Promise<"removed" | "notFound"> {
  return getDb().$transaction(async (tx) => {
    const entry = await tx.scanOptOut.findUnique({ where: { id }, select: { host: true } });
    if (!entry) return "notFound";
    await tx.scanOptOut.delete({ where: { id } });
    await recordAudit({ actorId, action: "scan_opt_out.removed", targetType: "ScanOptOut", targetId: id, metadata: { host: entry.host }, context }, tx);
    return "removed";
  });
}
