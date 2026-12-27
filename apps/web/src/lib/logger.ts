import pino, { type Logger, type LoggerOptions } from "pino";

/**
 * Structured JSON logging (docs/SECURITY.md section 11).
 * Secrets, tokens, passwords and personal data must never be logged.
 * The paths below are removed even if they are passed by mistake.
 */
export const redactedPaths = [
  "password",
  "passwordHash",
  "token",
  "accessToken",
  "refreshToken",
  "sessionToken",
  "secret",
  "twoFactorSecret",
  "authorization",
  "cookie",
  "email",
  "*.password",
  "*.passwordHash",
  "*.token",
  "*.accessToken",
  "*.refreshToken",
  "*.sessionToken",
  "*.secret",
  "*.twoFactorSecret",
  "*.authorization",
  "*.cookie",
  "*.email",
  "req.headers.authorization",
  "req.headers.cookie",
  'req.headers["x-keep-track-signature"]',
];

/** Receives every logged error (level error or fatal): Sentry, when it is enabled. */
export type ErrorReporter = (error: Error) => void;

// On globalThis: Next.js can load this module once per bundle.
const globalForReporter = globalThis as unknown as { keepTrackErrorReporter?: ErrorReporter };

export function setErrorReporter(reporter: ErrorReporter | undefined): void {
  if (reporter) globalForReporter.keepTrackErrorReporter = reporter;
  else delete globalForReporter.keepTrackErrorReporter;
}

/**
 * What leaves the server about a logged error: the fixed log message, the error's class and code,
 * and where it happened. Never the error's own message or the logged fields: a database or mail
 * error can repeat personal data (docs/SECURITY.md section 11).
 */
export function reportableError(args: unknown[]): Error {
  const [first, second] = args;
  const fields = (first instanceof Error ? { err: first } : typeof first === "object" && first ? first : {}) as { err?: unknown };
  const cause = fields.err instanceof Error ? fields.err : undefined;
  const code = (cause as { code?: unknown } | undefined)?.code;
  const message = typeof first === "string" ? first : typeof second === "string" ? second : "error";
  const safe = new Error(typeof code === "string" && /^[\w-]{1,40}$/.test(code) ? `${message} (${code})` : message);
  safe.name = cause?.name ?? "LoggedError";
  const frames = ((cause ?? safe).stack ?? "").split("\n").filter((line) => /^\s+at /.test(line));
  safe.stack = [`${safe.name}: ${safe.message}`, ...frames].join("\n");
  return safe;
}

export function createLogger(options: LoggerOptions = {}): Logger {
  return pino({
    level: process.env.LOG_LEVEL ?? "info",
    base: { service: "web", env: process.env.APP_ENV ?? "local" },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: { paths: redactedPaths, censor: "[redacted]" },
    formatters: {
      level: (label) => ({ level: label }),
    },
    hooks: {
      logMethod(args, method, level) {
        if (level >= 50) globalForReporter.keepTrackErrorReporter?.(reportableError(args));
        method.apply(this, args);
      },
    },
    ...options,
  });
}

export const logger = createLogger();
