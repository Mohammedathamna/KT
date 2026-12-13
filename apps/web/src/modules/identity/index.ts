/**
 * Identity module: sign-in with Better Auth, two-factor authentication, platform roles and
 * permissions (decision 0011, docs/SECURITY.md sections 5 and 6). Server code only, except
 * the components, which call this module's server actions.
 */
export {
  type AdminActor,
  assertPermission,
  ForbiddenError,
  hasPermission,
  type Permission,
  type PlatformRole,
} from "./permissions";
export { type AdminAccess, adminAccessFor } from "./policies";
export { hashPassword, PASSWORD_MIN_LENGTH } from "./password";
export {
  currentRequestContext,
  getAdminSession,
  listTeamMembers,
  requireAdminAction,
  requireAdminPage,
} from "./service";
export { signOutAction } from "./actions";
export { SignInForm } from "./components/sign-in-form";
export { TwoFactorForm } from "./components/two-factor-form";
export { TwoFactorSetup } from "./components/two-factor-setup";
