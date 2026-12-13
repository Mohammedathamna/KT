"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert, Button, Input } from "@/components/ui";
import { confirmTwoFactorSetupAction, startTwoFactorSetupAction, type TwoFactorSetupState } from "../actions";

const errorKeys = {
  "invalid-password": "invalidPassword",
  "invalid-code": "invalidCode",
  "rate-limited": "rateLimited",
  error: "error",
} as const;

/**
 * Mandatory two-factor setup for team members (decision 0011): confirm the password, scan
 * the QR code, save the backup codes, then prove it works with a first code.
 */
export function TwoFactorSetup() {
  const t = useTranslations("auth.setup");
  const [started, startAction, starting] = useActionState<TwoFactorSetupState, FormData>(startTwoFactorSetupAction, {
    status: "idle",
  });
  const [confirmed, confirmAction, confirming] = useActionState<TwoFactorSetupState, FormData>(
    confirmTwoFactorSetupAction,
    { status: "idle" },
  );

  if (started.status !== "scan") {
    return (
      <form action={startAction} className="flex flex-col gap-5">
        {started.status !== "idle" ? <Alert tone="error">{t(`errors.${errorKeys[started.status]}`)}</Alert> : null}
        <p>{t("passwordStep")}</p>
        <Input name="password" type="password" label={t("password")} autoComplete="current-password" required maxLength={128} />
        <Button type="submit" size="lg" disabled={starting}>
          {t("continue")}
        </Button>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <p>{t("scanStep")}</p>
        {/* The SVG is generated on the server by the qrcode library from the TOTP URI. */}
        <div
          role="img"
          aria-label={t("qrAlt")}
          className="size-48 rounded-lg border border-slate bg-white p-2"
          dangerouslySetInnerHTML={{ __html: started.qrSvg }}
        />
        <p className="text-sm">{t("secret")}</p>
        <code dir="ltr" className="w-fit rounded bg-gray-light px-2 py-1 font-mono text-sm break-all text-navy">
          {started.secret}
        </code>
      </section>

      <section className="flex flex-col gap-2" aria-labelledby="backup-codes-title">
        <h2 id="backup-codes-title" className="text-lg font-bold">
          {t("backupTitle")}
        </h2>
        <p className="text-sm">{t("backupBody")}</p>
        <ul dir="ltr" className="grid w-fit grid-cols-2 gap-x-6 gap-y-1 font-mono text-sm">
          {started.backupCodes.map((code) => (
            <li key={code}>{code}</li>
          ))}
        </ul>
      </section>

      <form action={confirmAction} className="flex flex-col gap-5">
        {confirmed.status !== "idle" && confirmed.status !== "scan" ? (
          <Alert tone="error">{t(`errors.${errorKeys[confirmed.status]}`)}</Alert>
        ) : null}
        <p>{t("codeStep")}</p>
        <Input name="code" label={t("code")} autoComplete="one-time-code" inputMode="numeric" required maxLength={6} dir="ltr" />
        <Button type="submit" size="lg" disabled={confirming}>
          {t("confirm")}
        </Button>
      </form>
    </div>
  );
}
