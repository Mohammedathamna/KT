import type { Instrumentation } from "next";

/**
 * Runs once when the Next.js server starts.
 * Validates configuration (the server must not start with invalid env)
 * and enables Sentry on the server when SENTRY_DSN is set.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { getServerEnv } = await import("@/lib/env");
  const env = getServerEnv();

  if (env.SENTRY_DSN) {
    const Sentry = await import("@sentry/nextjs");
    const { sentryPrivacyOptions } = await import("@/lib/sentry");
    Sentry.init({ dsn: env.SENTRY_DSN, environment: env.APP_ENV, ...sentryPrivacyOptions });
    const { setErrorReporter } = await import("@/lib/logger");
    setErrorReporter((error) => void Sentry.captureException(error));
  }
}

/** Forwards server request errors to Sentry when it is enabled. */
export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  if (!process.env.SENTRY_DSN || process.env.NEXT_RUNTIME !== "nodejs") return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.captureRequestError(...args);
};
