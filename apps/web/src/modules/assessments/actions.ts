"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requestContextFromHeaders } from "@/lib/request-context";
import { type AssessmentFormResult, type ReportRequestResult, requestReport, submitAssessmentForm } from "./service";

/** Server actions of the assessments module: thin wrappers that pass the request to the service. */

const echoedFields = ["url", "businessType", "country", "reportLocale"] as const;
export type AssessmentFormValues = Partial<Record<(typeof echoedFields)[number], string>>;

export type AssessmentFormState =
  | (Exclude<AssessmentFormResult, { status: "created" }> & { values?: AssessmentFormValues })
  | { status: "idle"; values?: AssessmentFormValues };

export async function submitAssessmentFormAction(_previous: AssessmentFormState, formData: FormData): Promise<AssessmentFormState> {
  const context = requestContextFromHeaders(await headers());
  const result = await submitAssessmentForm(Object.fromEntries(formData.entries()), context);
  // The token is in the address only: the status page is reached by whoever has the link.
  if (result.status === "created") redirect(`/${result.locale}/assessment/${result.token}`);
  return { ...result, values: echo(formData, echoedFields) };
}

const reportFields = ["name", "email", "objective", "consent"] as const;
export type ReportRequestValues = Partial<Record<(typeof reportFields)[number], string>>;

export type ReportRequestState =
  | { status: "requested"; values?: ReportRequestValues }
  | (Exclude<ReportRequestResult, { status: "requested" }> & { values?: ReportRequestValues })
  | { status: "idle"; values?: ReportRequestValues };

/** The visitor asks for the full report on the results page (decision 0017). */
export async function requestReportAction(_previous: ReportRequestState, formData: FormData): Promise<ReportRequestState> {
  const context = requestContextFromHeaders(await headers());
  const token = formData.get("token");
  const accessToken = typeof token === "string" ? token : "";
  const result = await requestReport(accessToken, Object.fromEntries(formData.entries()), context);
  if (result.status === "requested") {
    // The same page comes back with "on its way" in place of the form. A redirect to the
    // address the visitor is already on would not load it again.
    revalidatePath("/[locale]/assessment/[token]", "page");
    return { status: "requested" };
  }
  return { ...result, values: echo(formData, reportFields) };
}

/** What the visitor typed, shown again next to the errors. */
function echo<Field extends string>(formData: FormData, fields: readonly Field[]): Partial<Record<Field, string>> {
  const values: Partial<Record<Field, string>> = {};
  for (const field of fields) {
    const value = formData.get(field);
    if (typeof value === "string") values[field] = value.slice(0, 2048);
  }
  return values;
}
