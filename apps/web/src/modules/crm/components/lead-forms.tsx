"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { Alert, Button, Input, Select, Textarea } from "@/components/ui";
import {
  addLeadNoteAction,
  assignLeadAction,
  changeLeadStatusAction,
  type LeadUpdateState,
  setLeadFollowUpAction,
} from "../actions";
import { type LeadStatus, leadStatuses } from "../constants";

/** Admin forms on the lead page. Each posts to a server action that checks permissions again. */

const idle: LeadUpdateState = { status: "idle" };

function Result({ state }: { state: LeadUpdateState }) {
  const t = useTranslations("admin.lead.result");
  if (state.status === "idle") return null;
  return <Alert tone={state.status === "saved" ? "success" : "error"}>{t(state.status)}</Alert>;
}

export function LeadStatusForm({ leadId, status, lostReason }: { leadId: string; status: LeadStatus; lostReason: string | null }) {
  const t = useTranslations("admin");
  const [state, action, pending] = useActionState(changeLeadStatusAction, idle);
  const [selected, setSelected] = useState<string>(status);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="leadId" value={leadId} />
      <Select
        name="status"
        label={t("lead.status")}
        value={selected}
        onChange={(event) => setSelected(event.target.value)}
        options={leadStatuses.map((value) => ({ value, label: t(`statuses.${value}`) }))}
      />
      {selected === "LOST" ? <Input name="lostReason" label={t("lead.lostReason")} defaultValue={lostReason ?? ""} maxLength={500} required /> : null}
      <Button type="submit" className="w-fit" disabled={pending}>
        {t("lead.saveStatus")}
      </Button>
      <Result state={state} />
    </form>
  );
}

export function LeadAssignmentForm({
  leadId,
  assigneeId,
  team,
}: {
  leadId: string;
  assigneeId: string | null;
  team: readonly { id: string; name: string }[];
}) {
  const t = useTranslations("admin.lead");
  const [state, action, pending] = useActionState(assignLeadAction, idle);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="leadId" value={leadId} />
      <Select
        name="assigneeId"
        label={t("assignee")}
        defaultValue={assigneeId ?? ""}
        options={[{ value: "", label: t("nobody") }, ...team.map((member) => ({ value: member.id, label: member.name }))]}
      />
      <Button type="submit" variant="secondary" className="w-fit" disabled={pending}>
        {t("saveAssignee")}
      </Button>
      <Result state={state} />
    </form>
  );
}

export function LeadFollowUpForm({ leadId, date }: { leadId: string; date: string | null }) {
  const t = useTranslations("admin.lead");
  const [state, action, pending] = useActionState(setLeadFollowUpAction, idle);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="leadId" value={leadId} />
      <Input name="date" type="date" label={t("followUpDate")} hint={t("followUpHint")} defaultValue={date ?? ""} />
      <Button type="submit" variant="secondary" className="w-fit" disabled={pending}>
        {t("saveFollowUp")}
      </Button>
      <Result state={state} />
    </form>
  );
}

export function LeadNoteForm({ leadId }: { leadId: string }) {
  const t = useTranslations("admin.lead");
  const [state, action, pending] = useActionState(addLeadNoteAction, idle);
  return (
    // React clears the textarea after the action completes (uncontrolled form field).
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="leadId" value={leadId} />
      <Textarea name="body" label={t("note")} rows={4} required maxLength={5000} />
      <Button type="submit" variant="secondary" className="w-fit" disabled={pending}>
        {t("addNote")}
      </Button>
      <Result state={state} />
    </form>
  );
}
