"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert, Button, Input, Textarea } from "@/components/ui";
import {
  approveAndSendReportAction,
  editReportAction,
  type ReportActionState,
  regenerateReportAction,
  retryReportAction,
  revokeReportLinksAction,
} from "../actions";
import type { SendProblem, WorkState } from "../rules";
import type { ReportContent } from "../schemas";

function Result({ state }: { state: ReportActionState }) {
  const t = useTranslations("admin.report.result");
  if (state.status === "idle") return null;
  const tone = ["saved", "queued", "sending", "revoked"].includes(state.status) ? "success" : "error";
  return <Alert tone={tone}>{state.status === "blocked" ? t("blocked", { count: state.count }) : t(state.status)}</Alert>;
}

/** Edits every text of a draft. Finding references and structure are not editable. */
export function ReportEditForm({ reportId, content, dir }: { reportId: string; content: ReportContent; dir: "ltr" | "rtl" }) {
  const t = useTranslations("admin.report");
  const [state, action, pending] = useActionState<ReportActionState, FormData>(editReportAction, { status: "idle" });
  const area = (name: string, label: string, value: string, rows = 3) => (
    <Textarea key={name} name={name} label={label} defaultValue={value} rows={rows} maxLength={2000} dir={dir} />
  );
  const line = (name: string, label: string, value: string) => <Input key={name} name={name} label={label} defaultValue={value} maxLength={160} dir={dir} />;

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="reportId" value={reportId} />
      <Result state={state} />
      {area("executiveSummary", t("fields.executiveSummary"), content.executiveSummary, 5)}
      {content.categories.map((entry, i) => (
        <fieldset key={entry.category} className="flex flex-col gap-3 rounded-lg border border-gray-light p-3">
          <legend className="px-1 font-semibold">{t(`categories.${entry.category}`)}</legend>
          {area(`categories.${i}.summary`, t("fields.summary"), entry.summary)}
          {entry.issues.map((issue, j) => (
            <div key={j} className="flex flex-col gap-2 border-s-2 border-gray-light ps-3">
              {line(`categories.${i}.issues.${j}.title`, t("fields.issueTitle", { number: j + 1 }), issue.title)}
              {area(`categories.${i}.issues.${j}.explanation`, t("fields.explanation"), issue.explanation)}
              {area(`categories.${i}.issues.${j}.businessImpact`, t("fields.impact"), issue.businessImpact, 2)}
            </div>
          ))}
        </fieldset>
      ))}
      <fieldset className="flex flex-col gap-3 rounded-lg border border-gray-light p-3">
        <legend className="px-1 font-semibold">{t("fields.security")}</legend>
        {area("security.summary", t("fields.summary"), content.security.summary)}
        {content.security.observations.map((item, i) => (
          <div key={i} className="flex flex-col gap-2 border-s-2 border-gray-light ps-3">
            {line(`security.observations.${i}.title`, t("fields.issueTitle", { number: i + 1 }), item.title)}
            {area(`security.observations.${i}.explanation`, t("fields.explanation"), item.explanation)}
          </div>
        ))}
      </fieldset>
      <fieldset className="flex flex-col gap-3 rounded-lg border border-gray-light p-3">
        <legend className="px-1 font-semibold">{t("fields.actions")}</legend>
        {content.actions.map((item, i) => (
          <div key={i} className="flex flex-col gap-2 border-s-2 border-gray-light ps-3">
            {line(`actions.${i}.title`, t("fields.actionTitle", { number: i + 1 }), item.title)}
            {area(`actions.${i}.description`, t("fields.description"), item.description, 2)}
          </div>
        ))}
      </fieldset>
      {content.suggestions.length > 0 ? (
        <fieldset className="flex flex-col gap-3 rounded-lg border border-gray-light p-3">
          <legend className="px-1 font-semibold">{t("fields.suggestions")}</legend>
          {content.suggestions.map((item, i) => (
            <div key={i} className="flex flex-col gap-2 border-s-2 border-gray-light ps-3">
              {line(`suggestions.${i}.title`, t("fields.suggestionTitle", { number: i + 1 }), item.title)}
              {area(`suggestions.${i}.description`, t("fields.description"), item.description, 2)}
            </div>
          ))}
        </fieldset>
      ) : null}
      <Button type="submit" className="w-fit" disabled={pending} aria-disabled={pending}>
        {t("saveEdits")}
      </Button>
    </form>
  );
}

function OneButton({ reportId, action, label, variant, shownSentAt }: {
  reportId: string;
  action: typeof regenerateReportAction;
  label: string;
  variant?: "secondary";
  /** What this page showed as the last sending, so an old page cannot send the report twice. */
  shownSentAt?: string;
}) {
  const [state, formAction, pending] = useActionState<ReportActionState, FormData>(action, { status: "idle" });
  return (
    <form action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="reportId" value={reportId} />
      {shownSentAt ? <input type="hidden" name="shownSentAt" value={shownSentAt} /> : null}
      <Result state={state} />
      <Button type="submit" {...(variant ? { variant } : {})} className="w-fit" disabled={pending} aria-disabled={pending}>
        {label}
      </Button>
    </form>
  );
}

export function ReportActionsPanel({ reportId, status, hasActiveLink, work, sendProblem, sentAt }: {
  reportId: string;
  status: string;
  hasActiveLink: boolean;
  work: WorkState;
  sendProblem: SendProblem | null;
  /** ISO time of the last sending, or null. */
  sentAt: string | null;
}) {
  const t = useTranslations("admin.report");
  const kind = status === "APPROVED" ? "sending" : "writing";
  return (
    <div className="flex flex-col gap-4">
      {work !== "none" ? (
        <Alert tone={work === "running" || work === "queued" ? "info" : "error"}>
          {work === "stopped" && sendProblem ? t(`sendProblems.${sendProblem}`) : t(`work.${kind}.${work}`)}
        </Alert>
      ) : null}
      {work === "waiting" || work === "stopped" ? <OneButton reportId={reportId} action={retryReportAction} label={t("retry")} /> : null}
      {status === "DRAFT" ? <OneButton reportId={reportId} action={approveAndSendReportAction} label={t("approveAndSend")} /> : null}
      {status === "SENT" ? <OneButton reportId={reportId} action={approveAndSendReportAction} label={t("sendAgain")} variant="secondary" shownSentAt={sentAt ?? ""} /> : null}
      {status === "DRAFT" || status === "FAILED" ? <OneButton reportId={reportId} action={regenerateReportAction} label={t("regenerate")} variant="secondary" /> : null}
      {hasActiveLink ? <OneButton reportId={reportId} action={revokeReportLinksAction} label={t("revoke")} variant="secondary" /> : null}
    </div>
  );
}
