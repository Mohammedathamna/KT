import type { PlatformRole } from "./permissions";

/**
 * Who may use the admin (decision 0004, docs/SECURITY.md sections 5 and 6):
 * only enabled users with a platform role, and only after two-factor authentication
 * is set up. A user without a platform role is refused even when signed in.
 */
export type AdminAccess = "allowed" | "forbidden" | "needs-two-factor";

export interface AdminAccessSubject {
  platformRole: PlatformRole | null;
  disabledAt: Date | null;
  twoFactorEnabled: boolean;
}

export function adminAccessFor(user: AdminAccessSubject | null): AdminAccess {
  if (!user || !user.platformRole || user.disabledAt) return "forbidden";
  if (!user.twoFactorEnabled) return "needs-two-factor";
  return "allowed";
}
