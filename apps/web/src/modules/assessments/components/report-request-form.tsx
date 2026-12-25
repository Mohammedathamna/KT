"use client";

import { useLocale, useTranslations } from "next-intl";
import Script from "next/script";
import { useActionState, useEffect, useRef } from "react";
import { Alert, Button, Checkbox, Input, Textarea } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { type ReportRequestState, requestReportAction } from "../actions";
import { HONEYPOT_FIELD } from "../form-fields";
import type { ReportRequestField } from "../schemas";

interface ReportRequestFormProps {
  /** The visitor's access token: the last part of this page's address. */
  token: string;
  turnstileSiteKey?: string | undefined;
  /** CSP nonce for the Turnstile script (src/proxy.ts). */
  nonce?: string | undefined;
}

/**
 * Asks for the full report on the results page (decision 0017): the first moment contact
 * details are needed. Works without JavaScript, like the assessment form.
 */
export function ReportRequestForm({ token, turnstileSiteKey, nonce }: ReportRequestFormProps) {
  const t = useTranslations("reportRequest");
  const locale = useLocale();
  const [state, formAction, pending] = useActionState<ReportRequestState, FormData>(requestReportAction, { status: "idle" });
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state.status !== "idle") resultRef.current?.focus();
  }, [state]);

  const values = state.values ?? {};
  const invalid = new Set<ReportRequestField>(state.status === "invalid" ? state.fields : []);
  const error = (field: Exclude<ReportRequestField, "locale">) => (invalid.has(field) ? t(`errors.${field}`) : undefined);
  const generalError = {
    idle: undefined,
    requested: undefined,
    invalid: t("errors.summary"),
    unavailable: t("errors.unavailable"),
    "rate-limited": t("errors.rateLimited"),
    "bot-check-failed": t("errors.botCheck"),
    error: t("errors.error"),
  }[state.status];

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <div ref={resultRef} tabIndex={-1} className="outline-none">
        {generalError ? <Alert tone="error">{generalError}</Alert> : null}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Input name="name" defaultValue={values.name} label={t("name")} autoComplete="name" required maxLength={120} error={error("name")} />
        <Input name="email" defaultValue={values.email} type="email" label={t("email")} autoComplete="email" required maxLength={254} dir="ltr" error={error("email")} />
      </div>

      <Textarea name="objective" defaultValue={values.objective} label={t("objective")} hint={t("objectiveHint")} maxLength={2000} error={error("objective")} />

      <Checkbox
        name="consent"
        defaultChecked={values.consent === "on"}
        required
        error={error("consent")}
        label={t.rich("consent", {
          link: (chunks) => (
            <Link href="/privacy" className="font-medium text-blue underline underline-offset-4">
              {chunks}
            </Link>
          ),
        })}
      />

      {/* Honeypot: hidden from people, keyboard and screen readers. */}
      <div aria-hidden="true" className="absolute -start-[10000px] h-px w-px overflow-hidden">
        <label>
          {t("honeypot")}
          <input type="text" name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>

      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="locale" value={locale} />

      {turnstileSiteKey ? (
        <>
          <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" nonce={nonce} async defer />
          <div className="cf-turnstile" data-sitekey={turnstileSiteKey} data-language={locale} />
        </>
      ) : null}

      <Button type="submit" size="lg" className="w-fit" disabled={pending} aria-disabled={pending}>
        {pending ? t("sending") : t("submit")}
      </Button>
    </form>
  );
}
