/**
 * Accounts that exist only in local and CI test databases (e2e/seed-test-users.ts).
 * These passwords protect nothing real; .test addresses cannot receive email.
 */
export const e2eUsers = {
  admin: { email: "admin@e2e.keeptrack.test", name: "E2E Admin", password: "e2e-admin-password-not-secret" },
  customer: { email: "customer@e2e.keeptrack.test", name: "E2E Customer", password: "e2e-customer-password-not-secret" },
} as const;
