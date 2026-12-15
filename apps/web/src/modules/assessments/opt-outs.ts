import { z } from "zod";
import type { RequestContext } from "@/lib/request-context";
import { type AdminActor, assertPermission } from "@/modules/identity";
import { addOptOut, findOptOuts, removeOptOut } from "./opt-out-repository";
import { OPT_OUT_NOTE_MAX, optOutHost, type UrlProblem } from "./rules";

/** Admin side of the host opt-out list (SECURITY.md section 4). */

export type OptOutResult =
  | { status: "added"; host: string }
  | { status: "exists"; host: string }
  | { status: "invalid"; field: "host" | "note"; problem: UrlProblem | "required" | "tooLong" };

export async function listScanOptOuts(actor: AdminActor) {
  assertPermission(actor, "assessments.read");
  return findOptOuts();
}

export async function addScanOptOut(actor: AdminActor, values: { host?: unknown; note?: unknown }, context: RequestContext): Promise<OptOutResult> {
  assertPermission(actor, "assessments.write");
  const rawHost = typeof values.host === "string" ? values.host.trim() : "";
  if (!rawHost) return { status: "invalid", field: "host", problem: "required" };
  const parsed = optOutHost(rawHost);
  if (!parsed.ok) return { status: "invalid", field: "host", problem: parsed.problem };
  const note = typeof values.note === "string" ? values.note.trim() : "";
  if (note.length > OPT_OUT_NOTE_MAX) return { status: "invalid", field: "note", problem: "tooLong" };
  const outcome = await addOptOut(parsed.host, note || null, actor.userId, context);
  return { status: outcome, host: parsed.host };
}

export async function removeScanOptOut(actor: AdminActor, id: unknown, context: RequestContext): Promise<boolean> {
  assertPermission(actor, "assessments.write");
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return false;
  return (await removeOptOut(parsed.data, actor.userId, context)) === "removed";
}
