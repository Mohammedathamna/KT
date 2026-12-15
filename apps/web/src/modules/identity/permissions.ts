/**
 * Platform permissions (docs/DATABASE.md 4.1, StaffPermission). SUPER_ADMIN has all of them;
 * STAFF has only those granted. Every admin page and action checks one on the server.
 */
export const permissions = ["crm.read", "crm.write", "assessments.read", "assessments.write", "reports.read", "reports.review", "content.write", "projects.read", "projects.write"] as const;
export type Permission = (typeof permissions)[number];

export type PlatformRole = "SUPER_ADMIN" | "STAFF";

/** The signed-in team member, as every admin service receives it. */
export interface AdminActor {
  userId: string;
  name: string;
  email: string;
  locale: "en" | "ar";
  platformRole: PlatformRole;
  permissions: ReadonlySet<Permission>;
}

export function hasPermission(actor: Pick<AdminActor, "platformRole" | "permissions">, permission: Permission): boolean {
  return actor.platformRole === "SUPER_ADMIN" || actor.permissions.has(permission);
}

/** Keeps only known permission names (the table stores free text). */
export function toPermissionSet(names: readonly string[]): ReadonlySet<Permission> {
  return new Set(names.filter((name): name is Permission => (permissions as readonly string[]).includes(name)));
}

export class ForbiddenError extends Error {
  constructor(permission: Permission) {
    super(`Missing permission: ${permission}`);
    this.name = "ForbiddenError";
  }
}

export function assertPermission(actor: AdminActor, permission: Permission): void {
  if (!hasPermission(actor, permission)) throw new ForbiddenError(permission);
}
