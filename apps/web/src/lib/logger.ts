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

export function createLogger(options: LoggerOptions = {}): Logger {
  return pino({
    level: process.env.LOG_LEVEL ?? "info",
    base: { service: "web", env: process.env.APP_ENV ?? "local" },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: { paths: redactedPaths, censor: "[redacted]" },
    formatters: {
      level: (label) => ({ level: label }),
    },
    ...options,
  });
}

export const logger = createLogger();
