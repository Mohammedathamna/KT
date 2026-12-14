import { z } from "zod";

/**
 * Server-side environment, validated once at startup.
 * The app refuses to start with missing or invalid configuration (docs/SECURITY.md section 9).
 *
 * Only variables prefixed NEXT_PUBLIC_ reach the browser, and none of them may be secret.
 * There are none yet.
 */

/** Optional URL; an empty string counts as "not set". */
const optionalUrl = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value : undefined))
  .pipe(z.url().optional());

/** Optional string; an empty string counts as "not set". */
const optionalString = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value : undefined));

/** Optional email address; an empty string counts as "not set". */
const optionalEmail = optionalString.pipe(z.email().optional());

export const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_ENV: z.enum(["local", "staging", "production"]).default("local"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),

  /**
   * Public address of the website, without a trailing slash. Used for canonical URLs,
   * hreflang links, sitemap.xml and structured data. Must be https outside local.
   */
  SITE_URL: z
    .url()
    .default("http://localhost:3000")
    .transform((value) => value.replace(/\/+$/, "")),

  DATABASE_URL: z.url().refine((value) => value.startsWith("postgresql://") || value.startsWith("postgres://"), {
    message: "DATABASE_URL must be a PostgreSQL connection string",
  }),
  REDIS_URL: z.url().refine((value) => value.startsWith("redis://") || value.startsWith("rediss://"), {
    message: "REDIS_URL must start with redis:// or rediss://",
  }),

  /** Internal base URL of the assessment service (private network only). */
  ASSESSMENT_SERVICE_URL: z.url(),
  /** Bearer token the web app sends to the assessment service. */
  ASSESSMENT_SERVICE_TOKEN: z.string().min(32, "ASSESSMENT_SERVICE_TOKEN must be at least 32 characters"),
  /** HMAC secret used to verify result callbacks from the assessment service. */
  ASSESSMENT_CALLBACK_SECRET: z.string().min(32, "ASSESSMENT_CALLBACK_SECRET must be at least 32 characters"),

  SENTRY_DSN: optionalUrl,

  /** Signs session cookies and encrypts TOTP secrets (Better Auth, decision 0011). */
  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),

  /**
   * Outgoing email (decision 0011). Locally smtp://localhost:1025 (Mailpit, nothing leaves the
   * computer). When not set, emails are only logged (without their content). Required in production.
   */
  SMTP_URL: optionalUrl,
  EMAIL_FROM: z.string().trim().min(3).default("Keep Track <no-reply@keeptrack.localhost>"),
  /** Team address that receives new-lead notifications. */
  LEAD_NOTIFICATION_TO: optionalEmail,

  /**
   * Claude API key for AI reports (decision 0013), used by the worker only. Without it, locally and
   * in CI, reports are written by the built-in template writer. Required outside local.
   */
  ANTHROPIC_API_KEY: optionalString,
  /** Claude model for reports. */
  AI_MODEL: z.string().trim().min(3).default("claude-opus-5-5"),

  /** Cloudflare Turnstile on public forms. Optional locally, required in production. */
  TURNSTILE_SITE_KEY: optionalString,
  TURNSTILE_SECRET_KEY: optionalString,
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export class EnvValidationError extends Error {
  constructor(public readonly issues: string[]) {
    super(`Invalid environment configuration:\n${issues.map((issue) => `  - ${issue}`).join("\n")}`);
    this.name = "EnvValidationError";
  }
}

/** Parses an environment object. Error messages name the variable but never include its value. */
export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const result = serverEnvSchema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`);
    throw new EnvValidationError(issues);
  }

  const env = result.data;
  if (env.APP_ENV !== "local" && !env.SITE_URL.startsWith("https://")) {
    throw new EnvValidationError(["SITE_URL: must be an https:// address outside local"]);
  }
  if (env.APP_ENV !== "local" && env.ASSESSMENT_SERVICE_TOKEN === env.ASSESSMENT_CALLBACK_SECRET) {
    throw new EnvValidationError([
      "ASSESSMENT_CALLBACK_SECRET: must differ from ASSESSMENT_SERVICE_TOKEN (one secret per direction)",
    ]);
  }
  if (env.APP_ENV !== "local" && !env.ANTHROPIC_API_KEY) {
    throw new EnvValidationError(["ANTHROPIC_API_KEY: required outside local (AI reports, decision 0013)"]);
  }
  if (env.APP_ENV === "production") {
    const missing = (["SMTP_URL", "LEAD_NOTIFICATION_TO", "TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"] as const).filter(
      (name) => !env[name],
    );
    if (missing.length > 0) {
      throw new EnvValidationError(missing.map((name) => `${name}: required in production`));
    }
  }
  if (Boolean(env.TURNSTILE_SITE_KEY) !== Boolean(env.TURNSTILE_SECRET_KEY)) {
    throw new EnvValidationError(["TURNSTILE_SITE_KEY / TURNSTILE_SECRET_KEY: set both or neither"]);
  }
  return env;
}

let cached: ServerEnv | undefined;

/** Validated server environment. Throws on first use if configuration is invalid. */
export function getServerEnv(): ServerEnv {
  cached ??= parseServerEnv(process.env);
  return cached;
}
