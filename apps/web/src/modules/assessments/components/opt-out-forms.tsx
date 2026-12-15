"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert, Button, Input, Textarea } from "@/components/ui";
import { addOptOutAction, type OptOutFormState, removeOptOutAction } from "../opt-out-actions";
import { OPT_OUT_NOTE_MAX } from "../form-fields";

const idle: OptOutFormState = { status: "idle" };

/** Adds a website to the opt-out list (SECURITY.md section 4). */
export function AddOptOutForm() {
  const t = useTranslations("admin.optOuts");
  const problems = useTranslations("assessmentForm.urlProblems");
  const [state, formAction, pending] = useActionState(addOptOutAction, idle);
  const invalid = state.status === "invalid" ? state : null;
  const hostError =
    invalid?.field === "host" ? (invalid.problem === "required" ? t("errors.required") : problems(invalid.problem === "tooLong" ? "invalid" : invalid.problem)) : undefined;

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <Input
        name="host"
        dir="ltr"
        label={t("host")}
        hint={t("hostHint")}
        defaultValue={invalid?.values.host ?? ""}
        maxLength={2048}
        required
        error={hostError}
      />
      <Textarea
        name="note"
        label={t("note")}
        hint={t("noteHint")}
        defaultValue={invalid?.values.note ?? ""}
        maxLength={OPT_OUT_NOTE_MAX}
        rows={2}
        error={invalid?.field === "note" ? t("errors.tooLong", { max: OPT_OUT_NOTE_MAX }) : undefined}
      />
      <Button type="submit" className="w-fit" disabled={pending}>
        {t("add")}
      </Button>
      <div aria-live="polite">
        {state.status === "added" ? <Alert tone="success">{t("result.added", { host: state.host })}</Alert> : null}
        {state.status === "exists" ? <Alert tone="info">{t("result.exists", { host: state.host })}</Alert> : null}
        {state.status === "forbidden" || state.status === "error" ? <Alert tone="error">{t(`result.${state.status}`)}</Alert> : null}
      </div>
    </form>
  );
}

export function RemoveOptOutForm({ id, host }: { id: string; host: string }) {
  const t = useTranslations("admin.optOuts");
  const [state, formAction, pending] = useActionState(removeOptOutAction, idle);
  return (
    <form action={formAction} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="secondary" disabled={pending} aria-label={t("removeNamed", { host })}>
        {t("remove")}
      </Button>
      {state.status === "notFound" || state.status === "forbidden" || state.status === "error" ? (
        <span className="text-sm font-medium text-error">{t(`result.${state.status}`)}</span>
      ) : null}
    </form>
  );
}
