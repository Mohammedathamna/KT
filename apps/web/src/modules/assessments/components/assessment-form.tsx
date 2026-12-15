"use client";

import { useLocale, useTranslations } from "next-intl";
import Script from "next/script";
import { useActionState, useEffect, useRef } from "react";
import { Alert, Button, Checkbox, Input, Select, Textarea } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { type AssessmentFormState, submitAssessmentFormAction } from "../actions";
import { HONEYPOT_FIELD } from "../form-fields";
import type { AssessmentFormField } from "../schemas";

interface AssessmentFormProps {
  /** The CRM business types (passed by the page: modules share code only through their index). */
  businessTypes: readonly ("ECOMMERCE" | "SERVICE_BUSINESS" | "OTHER")[];
  /** Cloudflare Turnstile site key (public). Without it the widget is not shown (local development). */
  turnstileSiteKey?: string | undefined;
  /** CSP nonce for the Turnstile script (src/proxy.ts). */
  nonce?: string | undefined;
}

/**
 * Public assessment request form (decision 0012, item 12). Works without JavaScript (plain form
 * post to a server action, then a redirect to the status page).
 */
export function AssessmentForm({ businessTypes, turnstileSiteKey, nonce }: AssessmentFormProps) {
  const t = useTranslations("assessmentForm");
  const types = useTranslations("contactForm.businessTypes");
  const locale = useLocale();
  const [state, formAction, pending] = useActionState<AssessmentFormState, FormData>(submitAssessmentFormAction, { status: "idle" });
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state.status !== "idle") resultRef.current?.focus();
  }, [state]);

  const values = state.values ?? {};
  const invalid = new Set<AssessmentFormField>(state.status === "invalid" ? state.fields : []);
  const error = (field: Exclude<AssessmentFormField, "locale">) => (invalid.has(field) ? t(`errors.${field}`) : undefined);
  const urlError = state.status === "url-refused" ? t(`urlProblems.${state.problem}`) : error("url");
  const generalError =
    state.status === "rate-limited"
      ? t("errors.rateLimited")
      : state.status === "bot-check-failed"
        ? t("errors.botCheck")
        : state.status === "error"
          ? t("errors.error")
          : state.status === "invalid" || state.status === "url-refused"
            ? t("errors.summary")
            : undefined;

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <div ref={resultRef} tabIndex={-1} className="outline-none">
        {generalError ? <Alert tone="error">{generalError}</Alert> : null}
      </div>

      <Input
        name="url"
        defaultValue={values.url}
        type="text"
        inputMode="url"
        label={t("url")}
        hint={t("urlHint")}
        autoComplete="url"
        required
        maxLength={2048}
        dir="ltr"
        error={urlError}
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <Select
          name="businessType"
          label={t("businessType")}
          defaultValue={values.businessType ?? "ECOMMERCE"}
          options={businessTypes.map((type) => ({ value: type, label: types(type) }))}
          error={error("businessType")}
        />
        <Input name="country" defaultValue={values.country} label={t("country")} autoComplete="country-name" required maxLength={80} error={error("country")} />
        <Input name="name" defaultValue={values.name} label={t("name")} autoComplete="name" required maxLength={120} error={error("name")} />
        <Input name="email" defaultValue={values.email} type="email" label={t("email")} autoComplete="email" required maxLength={254} dir="ltr" error={error("email")} />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-navy">{t("reportLocale")}</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {(["ar", "en"] as const).map((option) => (
            <label key={option} className="flex min-h-11 items-center gap-2 text-navy">
              <input
                type="radio"
                name="reportLocale"
                value={option}
                defaultChecked={option === (values.reportLocale ?? locale)}
                className="size-5 accent-blue"
              />
              <span lang={option}>{t(`reportLocales.${option}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>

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

      <input type="hidden" name="locale" value={locale} />

      {turnstileSiteKey ? (
        <>
          <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" nonce={nonce} async defer />
          <div className="cf-turnstile" data-sitekey={turnstileSiteKey} data-language={locale} />
        </>
      ) : null}

      <p className="text-sm text-slate">{t("whatWeCheck")}</p>

      <Button type="submit" size="lg" className="w-fit" disabled={pending} aria-disabled={pending}>
        {pending ? t("sending") : t("submit")}
      </Button>
    </form>
  );
}
