"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert, Button, Input, Select, Textarea } from "@/components/ui";
import {
  changeProposalStatusAction,
  type ConversionState,
  convertLeadAction,
  type ProposalFormState,
  type ProposalStatusState,
  saveProposalAction,
} from "../actions";
import { type Currency, currencies, type ProposalStatus } from "../constants";
import type { ErrorCode } from "../proposal-rules";

/** Admin forms for proposals and lead conversion (decision 0015). Each action checks permissions again. */

export interface ProposalFormDefaults {
  title: string;
  locale: "en" | "ar";
  summary: string;
  items: string;
  notes: string;
  amount: string;
  currency: Currency;
  validUntil: string;
}

export function ProposalForm({ leadId, proposalId, defaults }: { leadId: string; proposalId?: string; defaults: ProposalFormDefaults }) {
  const t = useTranslations("admin.proposal");
  const [state, action, pending] = useActionState(saveProposalAction, { status: "idle" } as ProposalFormState);
  const values: Partial<Record<string, string>> = "values" in state ? state.values : {};
  const errors: Partial<Record<string, ErrorCode>> = state.status === "invalid" ? state.errors : {};
  const value = (name: keyof ProposalFormDefaults) => values[name] ?? defaults[name];
  const error = (name: string) => {
    const code = errors[name];
    return code && code !== "country" ? t(`errors.${code}`) : undefined;
  };

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="leadId" value={leadId} />
      {proposalId ? <input type="hidden" name="proposalId" value={proposalId} /> : null}
      <Input name="title" label={t("fields.title")} defaultValue={value("title")} maxLength={160} required error={error("title")} />
      <Select
        name="locale"
        label={t("fields.locale")}
        hint={t("fields.localeHint")}
        defaultValue={value("locale")}
        options={[
          { value: "en", label: t("languages.en") },
          { value: "ar", label: t("languages.ar") },
        ]}
        error={error("locale")}
      />
      <Textarea name="summary" label={t("fields.summary")} rows={5} defaultValue={value("summary")} maxLength={3000} required error={error("summary")} />
      <Textarea
        name="items"
        label={t("fields.items")}
        hint={t("fields.itemsHint")}
        rows={6}
        defaultValue={value("items")}
        required
        error={error("items")}
      />
      <Textarea name="notes" label={t("fields.notes")} hint={t("fields.notesHint")} rows={3} defaultValue={value("notes")} maxLength={2000} error={error("notes")} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Input
          name="amount"
          label={t("fields.amount")}
          hint={t("fields.amountHint")}
          inputMode="decimal"
          dir="ltr"
          defaultValue={value("amount")}
          required
          error={error("amount")}
        />
        <Select
          name="currency"
          label={t("fields.currency")}
          defaultValue={value("currency")}
          options={currencies.map((code) => ({ value: code, label: t(`currencies.${code}`) }))}
          error={error("currency")}
        />
        <Input name="validUntil" type="date" label={t("fields.validUntil")} defaultValue={value("validUntil")} required error={error("validUntil")} />
      </div>
      <Button type="submit" className="w-fit" disabled={pending}>
        {proposalId ? t("save") : t("create")}
      </Button>
      {state.status !== "idle" && state.status !== "invalid" ? (
        <Alert tone={state.status === "saved" ? "success" : "error"}>{t(`result.${state.status}`)}</Alert>
      ) : null}
      {state.status === "invalid" ? <Alert tone="error">{t("result.invalid")}</Alert> : null}
    </form>
  );
}

export function ProposalStatusForm({ proposalId, leadId, next }: { proposalId: string; leadId: string; next: readonly ProposalStatus[] }) {
  const t = useTranslations("admin");
  const [state, action, pending] = useActionState(changeProposalStatusAction, { status: "idle" } as ProposalStatusState);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3">
        {next.map((status) => (
          <form key={status} action={action}>
            <input type="hidden" name="proposalId" value={proposalId} />
            <input type="hidden" name="leadId" value={leadId} />
            <input type="hidden" name="status" value={status} />
            <Button type="submit" variant={status === "SENT" || status === "ACCEPTED" ? "primary" : "secondary"} disabled={pending}>
              {t(`proposal.markAs.${status}`)}
            </Button>
          </form>
        ))}
      </div>
      {state.status !== "idle" ? (
        <Alert tone={state.status === "saved" ? "success" : "error"}>{t(`proposal.statusResult.${state.status}`)}</Alert>
      ) : null}
    </div>
  );
}

export function ConvertLeadForm({ leadId, defaults }: { leadId: string; defaults: { name: string; country: string; defaultLocale: "en" | "ar" } }) {
  const t = useTranslations("admin.lead.convert");
  const [state, action, pending] = useActionState(convertLeadAction, { status: "idle" } as ConversionState);
  const values: Partial<Record<string, string>> = state.status === "invalid" ? state.values : {};
  const errors: Partial<Record<string, ErrorCode>> = state.status === "invalid" ? state.errors : {};
  const error = (name: string) => {
    const code = errors[name];
    return code === "required" || code === "tooLong" || code === "country" ? t(`errors.${code}`) : undefined;
  };
  return (
    <form action={action} className="flex flex-col gap-3">
      <p className="text-sm">{t("intro")}</p>
      <input type="hidden" name="leadId" value={leadId} />
      <Input name="name" label={t("name")} defaultValue={values.name ?? defaults.name} maxLength={160} required error={error("name")} />
      <Input
        name="country"
        label={t("country")}
        hint={t("countryHint")}
        dir="ltr"
        maxLength={2}
        defaultValue={values.country ?? defaults.country}
        error={error("country")}
      />
      <Select
        name="defaultLocale"
        label={t("language")}
        defaultValue={values.defaultLocale ?? defaults.defaultLocale}
        options={[
          { value: "en", label: t("languages.en") },
          { value: "ar", label: t("languages.ar") },
        ]}
      />
      <Button type="submit" className="w-fit" disabled={pending}>
        {t("submit")}
      </Button>
      {state.status !== "idle" && state.status !== "converted" ? <Alert tone="error">{t(`result.${state.status}`)}</Alert> : null}
    </form>
  );
}
