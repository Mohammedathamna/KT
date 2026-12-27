import nodemailer, { type Transporter } from "nodemailer";
import { getServerEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import type { EmailContent } from "./templates";

/**
 * Outgoing email over SMTP (decision 0011): Mailpit locally, the chosen provider's SMTP in
 * staging and production. Without SMTP_URL the email is not sent and only its subject is logged.
 */

const log = logger.child({ component: "email" });
let transporter: Transporter | undefined;

function getTransporter(smtpUrl: string): Transporter {
  // Short limits: a mail server that does not answer must not hold a worker for minutes.
  transporter ??= nodemailer.createTransport({ url: smtpUrl, connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 60_000 });
  return transporter;
}

/**
 * A failed send without the mail server's own words: they can repeat the recipient's address,
 * which must not reach the logs or Sentry (docs/SECURITY.md section 11).
 */
export class EmailError extends Error {
  readonly code: string | undefined;
  readonly command: string | undefined;
  readonly responseCode: number | undefined;

  constructor(cause: unknown) {
    const { code, command, responseCode } = (cause ?? {}) as { code?: string; command?: string; responseCode?: number };
    super(`Email not sent (${[code, command, responseCode].filter(Boolean).join(", ") || "unknown reason"})`);
    this.name = "EmailError";
    this.code = code;
    this.command = command;
    this.responseCode = responseCode;
  }
}

export async function sendEmail(to: string, content: EmailContent): Promise<void> {
  const env = getServerEnv();
  if (!env.SMTP_URL) {
    log.warn({ subject: content.subject }, "email not sent: SMTP_URL is not set");
    return;
  }
  try {
    await getTransporter(env.SMTP_URL).sendMail({ from: env.EMAIL_FROM, to, subject: content.subject, text: content.text });
  } catch (error) {
    throw new EmailError(error);
  }
  log.info({ subject: content.subject }, "email sent");
}
