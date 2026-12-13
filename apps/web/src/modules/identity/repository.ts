import { getDb } from "@/lib/db";

/** Database access for the identity module. Better Auth manages its own tables through its adapter. */

export function findUserForAccess(userId: string) {
  return getDb().user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      locale: true,
      platformRole: true,
      disabledAt: true,
      twoFactorEnabled: true,
      permissions: { select: { permission: true } },
    },
  });
}

/** Enabled team members, for assigning leads. */
export function findTeamMembers() {
  return getDb().user.findMany({
    where: { platformRole: { not: null }, disabledAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}
