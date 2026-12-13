"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { z } from "zod";
import { logger } from "@/lib/logger";
import { consumeRateLimit, rateLimits } from "@/lib/rate-limit";
import { requestContextFromHeaders } from "@/lib/request-context";
import { recordAudit } from "@/modules/audit";
import { getAuth } from "./auth";
import { PASSWORD_MAX_LENGTH } from "./password";
import { adminAccessFor } from "./policies";
import { signInAccountRateLimitKey } from "./rate-limit-keys";
import { findUserForAccess } from "./repository";
import { getAdminSession, recordSignIn } from "./service";

/**
 * Sign-in server actions (decision 0011). Each one validates its input, applies the
 * sign-in rate limits and returns a state for the form; nothing reveals whether an
 * email address has an account.
 */

const log = logger.child({ component: "sign-in" });

export type SignInState = { status: "idle" | "invalid" | "rate-limited" | "no-access" | "error"; email?: string };
export type TwoFactorState = { status: "idle" | "invalid" | "rate-limited" | "expired" | "error" };
export type TwoFactorSetupState =
  | { status: "idle" | "invalid-password" | "invalid-code" | "rate-limited" | "error" }
  | { status: "scan"; qrSvg: string; secret: string; backupCodes: string[] };

const signInSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
});

/** A 6-digit authenticator code, or a backup code (letters, digits and dashes). */
const codeSchema = z.object({
  code: z
    .string()
    .trim()
    .transform((value) => value.replace(/\s+/g, ""))
    .pipe(z.string().regex(/^(\d{6}|[A-Za-z0-9-]{8,24})$/)),
});

async function isRateLimited(keys: string[], rule: { windowSeconds: number; max: number }): Promise<boolean> {
  const results = await Promise.all(keys.map((key) => consumeRateLimit(key, rule)));
  return results.some((result) => !result.allowed);
}

export async function signInAction(_previous: SignInState, formData: FormData): Promise<SignInState> {
  const requestHeaders = await headers();
  const context = requestContextFromHeaders(requestHeaders);
  const rawEmail = formData.get("email");
  // The email is given back so the form keeps it after React resets the fields (never the password).
  const email = typeof rawEmail === "string" ? rawEmail.slice(0, 254) : "";
  const parsed = signInSchema.safeParse({ email: rawEmail, password: formData.get("password") });
  if (!parsed.success) return { status: "invalid", email };

  const [ipLimited, accountLimited] = await Promise.all([
    isRateLimited([`signin:ip:${context.ip ?? "unknown"}`], rateLimits.signInPerIp),
    isRateLimited([signInAccountRateLimitKey(parsed.data.email)], rateLimits.signInPerAccount),
  ]);
  if (ipLimited || accountLimited) return { status: "rate-limited", email };

  let result: Awaited<ReturnType<ReturnType<typeof getAuth>["api"]["signInEmail"]>>;
  try {
    result = await getAuth().api.signInEmail({ body: { email: parsed.data.email, password: parsed.data.password }, headers: requestHeaders });
  } catch {
    // Wrong email or password (Better Auth answers both the same way).
    return { status: "invalid", email };
  }

  if ("twoFactorRedirect" in result && result.twoFactorRedirect) redirect("/login/two-factor");
  if (!("user" in result)) return { status: "error", email };

  // Two-factor authentication is not set up yet: only team members may continue, to set it up.
  const user = await findUserForAccess(result.user.id);
  if (adminAccessFor(user) !== "needs-two-factor") {
    await getAuth().api.signOut({ headers: await headers() });
    return { status: "no-access" };
  }
  await recordSignIn(result.user.id, "password", context);
  redirect("/admin/two-factor-setup");
}

export async function verifyTwoFactorAction(_previous: TwoFactorState, formData: FormData): Promise<TwoFactorState> {
  const requestHeaders = await headers();
  const context = requestContextFromHeaders(requestHeaders);
  const parsed = codeSchema.safeParse({ code: formData.get("code") });
  if (!parsed.success) return { status: "invalid" };
  if (await isRateLimited([`2fa:ip:${context.ip ?? "unknown"}`], rateLimits.signInPerIp)) return { status: "rate-limited" };

  const isTotp = /^\d{6}$/.test(parsed.data.code);
  let userId: string;
  try {
    const result = isTotp
      ? await getAuth().api.verifyTOTP({ body: { code: parsed.data.code, trustDevice: false }, headers: requestHeaders })
      : await getAuth().api.verifyBackupCode({ body: { code: parsed.data.code, trustDevice: false }, headers: requestHeaders });
    userId = result.user.id;
  } catch (error) {
    const message = error instanceof Error ? error.message.toLowerCase() : "";
    if (message.includes("cookie") || message.includes("expired") || message.includes("session")) return { status: "expired" };
    return { status: "invalid" };
  }

  const user = await findUserForAccess(userId);
  if (adminAccessFor(user) !== "allowed") {
    await getAuth().api.signOut({ headers: await headers() });
    redirect("/login?error=no-access");
  }
  await recordSignIn(userId, isTotp ? "totp" : "backup-code", context);
  redirect("/admin");
}

/** Step 1 of the setup: confirms the password and shows the QR code and backup codes. */
export async function startTwoFactorSetupAction(_previous: TwoFactorSetupState, formData: FormData): Promise<TwoFactorSetupState> {
  const session = await getAdminSession();
  if (session.access !== "needs-two-factor") redirect("/admin");

  const requestHeaders = await headers();
  const context = requestContextFromHeaders(requestHeaders);
  if (await isRateLimited([`2fa-setup:ip:${context.ip ?? "unknown"}`], rateLimits.signInPerIp)) return { status: "rate-limited" };

  const password = z.string().min(1).max(PASSWORD_MAX_LENGTH).safeParse(formData.get("password"));
  if (!password.success) return { status: "invalid-password" };

  try {
    const result = await getAuth().api.enableTwoFactor({
      body: { password: password.data, method: "totp" },
      headers: requestHeaders,
    });
    if (result.method !== "totp") return { status: "error" };
    const { totpURI, backupCodes } = result;
    const secret = new URL(totpURI).searchParams.get("secret") ?? "";
    const qrSvg = await QRCode.toString(totpURI, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
    return { status: "scan", qrSvg, secret, backupCodes };
  } catch (error) {
    log.warn({ err: error instanceof Error ? error.message : "unknown" }, "two-factor setup refused");
    return { status: "invalid-password" };
  }
}

/** Step 2 of the setup: a code from the app proves the secret was saved, then 2FA is on. */
export async function confirmTwoFactorSetupAction(_previous: TwoFactorSetupState, formData: FormData): Promise<TwoFactorSetupState> {
  const session = await getAdminSession();
  if (session.access !== "needs-two-factor" || !session.actor) redirect("/admin");

  const requestHeaders = await headers();
  const context = requestContextFromHeaders(requestHeaders);
  if (await isRateLimited([`2fa-setup:ip:${context.ip ?? "unknown"}`], rateLimits.signInPerIp)) return { status: "rate-limited" };

  const parsed = z.object({ code: z.string().trim().regex(/^\d{6}$/) }).safeParse({ code: formData.get("code") });
  if (!parsed.success) return { status: "invalid-code" };

  try {
    await getAuth().api.verifyTOTP({ body: { code: parsed.data.code }, headers: requestHeaders });
  } catch {
    return { status: "invalid-code" };
  }
  const userId = session.actor.userId;
  await recordAudit({ actorId: userId, action: "user.two_factor_enabled", targetType: "User", targetId: userId, context });
  redirect("/admin");
}

export async function signOutAction(): Promise<void> {
  await getAuth().api.signOut({ headers: await headers() });
  redirect("/login");
}
