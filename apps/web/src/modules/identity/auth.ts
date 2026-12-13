import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { haveIBeenPwned, twoFactor } from "better-auth/plugins";
import { getDb } from "@/lib/db";
import { getServerEnv } from "@/lib/env";
import { hashPassword, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, verifyPassword } from "./password";

/**
 * Better Auth configuration (decision 0011). Used only on the server, through the identity
 * module's actions: no /api/auth route is mounted, so every sign-in goes through our own
 * rate limits and audit log (actions.ts).
 */

/** Sessions end after 8 hours without activity (docs/SECURITY.md section 5). */
const SESSION_SECONDS = 8 * 60 * 60;

function createAuth() {
  const env = getServerEnv();
  return betterAuth({
    appName: "Keep Track",
    baseURL: env.SITE_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: prismaAdapter(getDb(), { provider: "postgresql" }),
    telemetry: { enabled: false },
    advanced: {
      // Ids come from the database schema (uuid v7), like every other table.
      database: { generateId: false },
      useSecureCookies: env.APP_ENV !== "local",
      cookiePrefix: "kt",
    },
    emailAndPassword: {
      enabled: true,
      // Accounts are created by the seed and, later, by a SUPER_ADMIN.
      disableSignUp: true,
      minPasswordLength: PASSWORD_MIN_LENGTH,
      maxPasswordLength: PASSWORD_MAX_LENGTH,
      password: {
        hash: hashPassword,
        verify: ({ hash, password }) => verifyPassword(hash, password),
      },
    },
    session: {
      expiresIn: SESSION_SECONDS,
      // Refreshing at most once an hour keeps the database quiet; a session therefore ends
      // between 7 and 8 hours after the last activity.
      updateAge: 60 * 60,
    },
    plugins: [
      twoFactor({
        issuer: "Keep Track",
        // Enabling needs a valid code first, so a mistyped secret cannot lock anyone out.
        skipVerificationOnEnable: false,
        accountLockout: { enabled: true, maxFailedAttempts: 5, durationSeconds: 15 * 60 },
        // Backup codes are encrypted at rest like the TOTP secret (the default stores them in plain text).
        backupCodeOptions: { storeBackupCodes: "encrypted" },
      }),
      // Checks new passwords against known breaches (k-anonymity) outside local development.
      ...(env.APP_ENV === "local" ? [] : [haveIBeenPwned()]),
      // Must be last: applies cookies set during server actions.
      nextCookies(),
    ],
  });
}

type Auth = ReturnType<typeof createAuth>;
const globalForAuth = globalThis as unknown as { auth?: Auth };

export function getAuth(): Auth {
  globalForAuth.auth ??= createAuth();
  return globalForAuth.auth;
}
