"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert, Button, Input } from "@/components/ui";
import { type TwoFactorState, verifyTwoFactorAction } from "../actions";

const errorKeys = { invalid: "invalid", "rate-limited": "rateLimited", expired: "expired", error: "error" } as const;

/** Step 2 of the admin sign-in: a code from the authenticator app or a backup code. */
export function TwoFactorForm() {
  const t = useTranslations("auth.twoFactor");
  const [state, action, pending] = useActionState<TwoFactorState, FormData>(verifyTwoFactorAction, { status: "idle" });
  return (
    <form action={action} className="flex flex-col gap-5">
      {state.status !== "idle" ? (
        <Alert tone="error">
          {t(`errors.${errorKeys[state.status]}`)}{" "}
          {state.status === "expired" ? (
            <Link href="/login" className="font-medium text-blue underline underline-offset-4">
              {t("restart")}
            </Link>
          ) : null}
        </Alert>
      ) : null}
      <Input
        name="code"
        label={t("code")}
        autoComplete="one-time-code"
        inputMode="text"
        required
        maxLength={24}
        dir="ltr"
        autoFocus
      />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? t("submitting") : t("submit")}
      </Button>
    </form>
  );
}
