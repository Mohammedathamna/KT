"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert, Button, Input } from "@/components/ui";
import { type SignInState, signInAction } from "../actions";

const errorKeys = { invalid: "invalid", "rate-limited": "rateLimited", "no-access": "noAccess", error: "error" } as const;

/** Email and password, step 1 of the admin sign-in. `initialError` comes from a redirect (?error=no-access). */
export function SignInForm({ initialError }: { initialError?: "no-access" | undefined }) {
  const t = useTranslations("auth");
  const [state, action, pending] = useActionState<SignInState, FormData>(signInAction, {
    status: initialError ?? "idle",
  });
  return (
    <form action={action} className="flex flex-col gap-5">
      {state.status !== "idle" ? <Alert tone="error">{t(`errors.${errorKeys[state.status]}`)}</Alert> : null}
      <Input name="email" defaultValue={state.email} type="email" label={t("email")} autoComplete="username" required dir="ltr" maxLength={254} />
      <Input name="password" type="password" label={t("password")} autoComplete="current-password" required maxLength={128} />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? t("submitting") : t("submit")}
      </Button>
    </form>
  );
}
