"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";
import { Alert, Button, Input, Select, Textarea } from "@/components/ui";
import { type ContentFormState, saveCaseStudyAction, saveInsightAction, saveServiceAction } from "../actions";

type Values = Record<string, string>;
type Action = (previous: ContentFormState, formData: FormData) => Promise<ContentFormState>;

const languages = [
  { locale: "en", dir: "ltr" },
  { locale: "ar", dir: "rtl" },
] as const;

/** Shared plumbing: the action state, field values (echoed after an error) and error texts. */
function useContentForm(action: Action, initial: Values) {
  const t = useTranslations("admin.content");
  const [state, formAction, pending] = useActionState<ContentFormState, FormData>(action, { status: "idle" });
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.status !== "idle") resultRef.current?.focus();
  }, [state]);
  const values = state.status === "invalid" || state.status === "saved" ? state.values : initial;
  const errors = state.status === "invalid" ? state.errors : {};
  const error = (name: string) => (errors[name] ? t(`errors.${errors[name] as "required"}`) : undefined);
  const result = (
    <div ref={resultRef} tabIndex={-1} className="outline-none">
      {state.status === "saved" ? <Alert tone="success">{t("saved")}</Alert> : null}
      {state.status === "invalid" ? <Alert tone="error">{errors.form ? t(`errors.${errors.form as "noLanguage"}`) : t("errors.summary")}</Alert> : null}
      {state.status === "forbidden" || state.status === "notFound" || state.status === "error" ? <Alert tone="error">{t(`errors.${state.status}`)}</Alert> : null}
    </div>
  );
  return { t, formAction, pending, values, error, result };
}

interface FieldProps {
  name: string;
  label: string;
  values: Values;
  error: (name: string) => string | undefined;
  dir?: "ltr" | "rtl";
  hint?: string;
  rows?: number;
  type?: "text" | "date" | "number";
  maxLength?: number;
}

function Field({ name, label, values, error, dir, hint, rows, type = "text", maxLength = 2000 }: FieldProps) {
  const common = { name, label, defaultValue: values[name] ?? "", error: error(name), ...(dir ? { dir } : {}), ...(hint ? { hint } : {}) };
  return rows ? <Textarea {...common} rows={rows} maxLength={maxLength} /> : <Input {...common} type={type} maxLength={maxLength} />;
}

function Publication({ values, error, t }: { values: Values; error: FieldProps["error"]; t: ReturnType<typeof useTranslations<"admin.content">> }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Select
        name="status"
        label={t("fields.status")}
        defaultValue={values.status ?? "DRAFT"}
        options={(["DRAFT", "PUBLISHED", "ARCHIVED"] as const).map((value) => ({ value, label: t(`statuses.${value}`) }))}
        error={error("status")}
      />
      <Field name="publishedAt" label={t("fields.publishedAt")} hint={t("hints.publishedAt")} type="date" values={values} error={error} />
    </div>
  );
}

function SaveButton({ pending, label }: { pending: boolean; label: string }) {
  return (
    <Button type="submit" className="w-fit" disabled={pending} aria-disabled={pending}>
      {label}
    </Button>
  );
}

export function CaseStudyForm({ id, initial }: { id: string | null; initial: Values }) {
  const { t, formAction, pending, values, error, result } = useContentForm(saveCaseStudyAction, initial);
  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      <input type="hidden" name="id" value={id ?? ""} />
      {result}
      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          name="kind"
          label={t("fields.kind")}
          hint={t("hints.kind")}
          defaultValue={values.kind ?? "CONCEPT"}
          options={(["CONCEPT", "INTERNAL_DEMO", "CLIENT_PROJECT"] as const).map((value) => ({ value, label: t(`kinds.${value}`) }))}
          error={error("kind")}
        />
        <Field name="sortOrder" label={t("fields.sortOrder")} hint={t("hints.sortOrder")} type="number" values={values} error={error} maxLength={5} />
      </div>
      <Publication values={values} error={error} t={t} />
      <Field name="clientPermissionAt" label={t("fields.clientPermissionAt")} hint={t("hints.clientPermissionAt")} type="date" values={values} error={error} />

      <fieldset className="flex flex-col gap-3 rounded-lg border border-gray-light p-4">
        <legend className="px-1 font-semibold">{t("fields.outcomes")}</legend>
        <p className="text-sm text-slate">{t("hints.outcomes")}</p>
        {[0, 1, 2].map((index) => (
          <div key={index} className="grid gap-3 sm:grid-cols-4">
            <Field name={`outcomes.${index}.metric`} label={t("fields.metric", { number: index + 1 })} values={values} error={error} maxLength={160} />
            <Field name={`outcomes.${index}.value`} label={t("fields.value")} values={values} error={error} maxLength={160} />
            <Field name={`outcomes.${index}.measuredAt`} label={t("fields.measuredAt")} type="date" values={values} error={error} />
            <Field name={`outcomes.${index}.source`} label={t("fields.source")} values={values} error={error} maxLength={160} />
          </div>
        ))}
      </fieldset>

      {languages.map(({ locale, dir }) => (
        <fieldset key={locale} className="flex flex-col gap-3 rounded-lg border border-gray-light p-4">
          <legend className="px-1 font-semibold">{t(`languages.${locale}`)}</legend>
          <p className="text-sm text-slate">{t("hints.language")}</p>
          <Field name={`${locale}.slug`} label={t("fields.slug")} hint={t("hints.slug")} dir="ltr" values={values} error={error} maxLength={120} />
          <Field name={`${locale}.title`} label={t("fields.title")} dir={dir} values={values} error={error} maxLength={160} />
          <Field name={`${locale}.projectType`} label={t("fields.projectType")} dir={dir} values={values} error={error} maxLength={120} />
          <Field name={`${locale}.summary`} label={t("fields.summary")} dir={dir} rows={2} values={values} error={error} maxLength={400} />
          <Field name={`${locale}.challenge`} label={t("fields.challenge")} dir={dir} rows={3} values={values} error={error} />
          <Field name={`${locale}.solution`} label={t("fields.solution")} dir={dir} rows={3} values={values} error={error} />
          <Field name={`${locale}.body`} label={t("fields.body")} hint={t("hints.body")} dir={dir} rows={8} values={values} error={error} maxLength={20000} />
          <Field name={`${locale}.seoTitle`} label={t("fields.seoTitle")} dir={dir} values={values} error={error} maxLength={70} />
          <Field name={`${locale}.seoDescription`} label={t("fields.seoDescription")} dir={dir} values={values} error={error} maxLength={170} />
        </fieldset>
      ))}
      <SaveButton pending={pending} label={t("save")} />
    </form>
  );
}

export function InsightForm({ id, initial }: { id: string | null; initial: Values }) {
  const { t, formAction, pending, values, error, result } = useContentForm(saveInsightAction, initial);
  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      <input type="hidden" name="id" value={id ?? ""} />
      {result}
      <Publication values={values} error={error} t={t} />
      {languages.map(({ locale, dir }) => (
        <fieldset key={locale} className="flex flex-col gap-3 rounded-lg border border-gray-light p-4">
          <legend className="px-1 font-semibold">{t(`languages.${locale}`)}</legend>
          <p className="text-sm text-slate">{t("hints.language")}</p>
          <Field name={`${locale}.slug`} label={t("fields.slug")} hint={t("hints.slug")} dir="ltr" values={values} error={error} maxLength={120} />
          <Field name={`${locale}.title`} label={t("fields.title")} dir={dir} values={values} error={error} maxLength={160} />
          <Field name={`${locale}.summary`} label={t("fields.summary")} dir={dir} rows={2} values={values} error={error} maxLength={400} />
          <Field name={`${locale}.body`} label={t("fields.body")} hint={t("hints.body")} dir={dir} rows={12} values={values} error={error} maxLength={20000} />
          <Field name={`${locale}.seoTitle`} label={t("fields.seoTitle")} dir={dir} values={values} error={error} maxLength={70} />
          <Field name={`${locale}.seoDescription`} label={t("fields.seoDescription")} dir={dir} values={values} error={error} maxLength={170} />
        </fieldset>
      ))}
      <SaveButton pending={pending} label={t("save")} />
    </form>
  );
}

export function ServiceForm({ serviceKey, initial }: { serviceKey: string; initial: Values }) {
  const { t, formAction, pending, values, error, result } = useContentForm(saveServiceAction, initial);
  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      <input type="hidden" name="key" value={serviceKey} />
      {result}
      {languages.map(({ locale, dir }) => (
        <fieldset key={locale} className="flex flex-col gap-3 rounded-lg border border-gray-light p-4">
          <legend className="px-1 font-semibold">{t(`languages.${locale}`)}</legend>
          <Field name={`${locale}.title`} label={t("fields.title")} dir={dir} values={values} error={error} maxLength={120} />
          <Field name={`${locale}.summary`} label={t("fields.summary")} dir={dir} rows={2} values={values} error={error} maxLength={300} />
          {[0, 1, 2].map((index) => (
            <Field key={index} name={`${locale}.deliverables.${index}`} label={t("fields.deliverable", { number: index + 1 })} dir={dir} values={values} error={error} maxLength={160} />
          ))}
          <Field name={`${locale}.intro`} label={t("fields.intro")} dir={dir} rows={3} values={values} error={error} maxLength={1200} />
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="flex flex-col gap-2 border-s-2 border-gray-light ps-3">
              <Field name={`${locale}.includes.${index}.title`} label={t("fields.includeTitle", { number: index + 1 })} dir={dir} values={values} error={error} maxLength={120} />
              <Field name={`${locale}.includes.${index}.body`} label={t("fields.includeBody")} dir={dir} rows={2} values={values} error={error} maxLength={600} />
            </div>
          ))}
          <Field name={`${locale}.audience`} label={t("fields.audience")} dir={dir} rows={3} values={values} error={error} maxLength={1200} />
          <Field name={`${locale}.seoTitle`} label={t("fields.seoTitle")} dir={dir} values={values} error={error} maxLength={70} />
          <Field name={`${locale}.seoDescription`} label={t("fields.seoDescription")} dir={dir} values={values} error={error} maxLength={170} />
        </fieldset>
      ))}
      <SaveButton pending={pending} label={t("save")} />
    </form>
  );
}
