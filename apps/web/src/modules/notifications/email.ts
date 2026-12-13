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
  transporter ??= nodemailer.createTransport(smtpUrl);
  return transporter;
}

export async function sendEmail(to: string, content: EmailContent): Promise<void> {
  const env = getServerEnv();
  if (!env.SMTP_URL) {
    log.warn({ subject: content.subject }, "email not sent: SMTP_URL is not set");
    return;
  }
  await getTransporter(env.SMTP_URL).sendMail({ from: env.EMAIL_FROM, to, subject: content.subject, text: content.text });
  log.info({ subject: content.subject }, "email sent");
}
