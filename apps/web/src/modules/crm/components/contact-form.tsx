"use client";

import { useLocale, useTranslations } from "next-intl";
import Script from "next/script";
import { useActionState, useEffect, useRef } from "react";
import { Alert, Button, Checkbox, Input, Select, Textarea } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { type LeadFormState, submitLeadFormAction } from "../actions";
import { HONEYPOT_FIELD } from "../rules";
import { businessTypes, requestTypes } from "../constants";
import type { LeadFormField } from "../schemas";

interface ContactFormProps {
  /** Cloudflare Turnstile site key (public). Without it the widget is not shown (local development). */
  turnstileSiteKey?: string | undefined;
  /** CSP nonce for the Turnstile script (src/proxy.ts). */
  nonce?: string | undefined;
}

/**
 * Contact page form (decision 0011): consultation request or message. Works without
 * JavaScript (plain form post to a server action); with JavaScript the result appears
 * without a page reload and focus moves to it.
 */
export function ContactForm({ turnstileSiteKey, nonce }: ContactFormProps) {
  const t = useTranslations("contactForm");
  const locale = useLocale();
  const [state, formAction, pending] = useActionState<LeadFormState, FormData>(submitLeadFormAction, { status: "idle" });
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state.status !== "idle") resultRef.current?.focus();
  }, [state]);

  if (state.status === "sent") {
    return (
      <div ref={resultRef} tabIndex={-1} className="outline-none">
        <Alert tone="success">
          <p className="font-bold">{t("sent.title")}</p>
          <p className="mt-1">{t("sent.body")}</p>
        </Alert>
      </div>
    );
  }

  // React resets the form after each submission; the fields start again from these values.
  const values = state.values ?? {};
  const invalid = new Set<LeadFormField>(state.status === "invalid" ? state.fields : []);
  const error = (field: Exclude<LeadFormField, "locale">) => (invalid.has(field) ? t(`errors.${field}`) : undefined);
  const generalError =
    state.status === "rate-limited"
      ? t("errors.rateLimited")
      : state.status === "bot-check-failed"
        ? t("errors.botCheck")
        : state.status === "error"
          ? t("errors.error")
          : state.status === "invalid"
            ? t("errors.summary")
            : undefined;

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <div ref={resultRef} tabIndex={-1} className="outline-none">
        {generalError ? <Alert tone="error">{generalError}</Alert> : null}
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-navy">{t("requestType")}</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {requestTypes.map((type) => (
            <label key={type} className="flex min-h-11 items-center gap-2 text-navy">
              <input type="radio" name="requestType" value={type} defaultChecked={type === (values.requestType ?? "consultation")} className="size-5 accent-blue" />
              {t(`requestTypes.${type}`)}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2">
        <Input name="name" defaultValue={values.name} label={t("name")} autoComplete="name" required maxLength={120} error={error("name")} />
        <Input name="email" defaultValue={values.email} type="email" label={t("email")} autoComplete="email" required maxLength={254} dir="ltr" error={error("email")} />
        <Input name="phone" defaultValue={values.phone} type="tel" label={t("phone")} hint={t("phoneHint")} autoComplete="tel" maxLength={40} dir="ltr" error={error("phone")} />
        <Input name="businessName" defaultValue={values.businessName} label={t("businessName")} autoComplete="organization" maxLength={160} error={error("businessName")} />
        <Select
          name="businessType"
          label={t("businessType")}
          defaultValue={values.businessType ?? "ECOMMERCE"}
          options={businessTypes.map((type) => ({ value: type, label: t(`businessTypes.${type}`) }))}
          error={error("businessType")}
        />
        <Input name="country" defaultValue={values.country} label={t("country")} autoComplete="country-name" maxLength={80} error={error("country")} />
      </div>

      <Textarea name="message" defaultValue={values.message} label={t("message")} hint={t("messageHint")} required minLength={10} maxLength={4000} error={error("message")} />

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

      {/* Honeypot: hidden from people, keyboard and screen readers (crm/rules.ts). */}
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

      <Button type="submit" size="lg" className="w-fit" disabled={pending} aria-disabled={pending}>
        {pending ? t("sending") : t("submit")}
      </Button>
    </form>
  );
}
