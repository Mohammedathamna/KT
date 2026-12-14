import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { requestContextFromHeaders, type RequestContext } from "@/lib/request-context";
import { recordAudit } from "@/modules/audit";
import { getAuth } from "./auth";
import { type AdminActor, assertPermission, hasPermission, type Permission, toPermissionSet } from "./permissions";
import { type AdminAccess, adminAccessFor } from "./policies";
import { findTeamMembers, findUserForAccess } from "./repository";

/** Server-side access checks for /admin (docs/SECURITY.md section 6). */

export interface AdminSession {
  access: AdminAccess | "signed-out";
  actor: AdminActor | null;
}

export async function getAdminSession(): Promise<AdminSession> {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) return { access: "signed-out", actor: null };

  const user = await findUserForAccess(session.user.id);
  const access = adminAccessFor(user);
  if (!user || !user.platformRole || access === "forbidden") return { access: "forbidden", actor: null };

  return {
    access,
    actor: {
      userId: user.id,
      name: user.name,
      email: user.email,
      locale: user.locale,
      platformRole: user.platformRole,
      permissions: toPermissionSet(user.permissions.map((entry) => entry.permission)),
    },
  };
}

/**
 * For admin pages and layouts: returns the signed-in team member or redirects
 * (sign-in, two-factor setup, or the sign-in page's "no access" message).
 */
export async function requireAdminPage(permission?: Permission): Promise<AdminActor> {
  const { access, actor } = await getAdminSession();
  if (access === "signed-out") redirect("/login");
  if (access === "needs-two-factor") redirect("/admin/two-factor-setup");
  if (access !== "allowed" || !actor) redirect("/login?error=no-access");
  if (permission) assertPermission(actor, permission);
  return actor;
}

/** For admin server actions: the actor, or a ForbiddenError (never a redirect mid-action). */
export async function requireAdminAction(permission: Permission): Promise<AdminActor> {
  const { access, actor } = await getAdminSession();
  if (access !== "allowed" || !actor) throw new Error("Not signed in to the admin");
  assertPermission(actor, permission);
  return actor;
}

export async function currentRequestContext(): Promise<RequestContext> {
  return requestContextFromHeaders(await headers());
}

/** Records a completed sign-in of a team member (audit log, last sign-in time). */
export async function recordSignIn(userId: string, method: "password" | "totp" | "backup-code", context: RequestContext) {
  await getDb().$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
    await recordAudit({ actorId: userId, action: "user.signed_in", targetType: "User", targetId: userId, metadata: { method }, context }, tx);
  });
}

/** Team members for assignment lists (leads and projects). */
export async function listTeamMembers(actor: AdminActor) {
  if (!hasPermission(actor, "projects.read")) assertPermission(actor, "crm.read");
  return findTeamMembers();
}
