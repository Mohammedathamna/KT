"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requestContextFromHeaders } from "@/lib/request-context";
import { type AssessmentFormResult, submitAssessmentForm } from "./service";

/** Server actions of the assessments module: thin wrappers that pass the request to the service. */

const echoedFields = ["url", "businessType", "country", "reportLocale", "name", "email", "objective", "consent"] as const;
export type AssessmentFormValues = Partial<Record<(typeof echoedFields)[number], string>>;

export type AssessmentFormState =
  | (Exclude<AssessmentFormResult, { status: "created" }> & { values?: AssessmentFormValues })
  | { status: "idle"; values?: AssessmentFormValues };

export async function submitAssessmentFormAction(_previous: AssessmentFormState, formData: FormData): Promise<AssessmentFormState> {
  const context = requestContextFromHeaders(await headers());
  const result = await submitAssessmentForm(Object.fromEntries(formData.entries()), context);
  // The token is in the address only: the status page is reached by whoever has the link.
  if (result.status === "created") redirect(`/${result.locale}/assessment/${result.token}`);
  const values: AssessmentFormValues = {};
  for (const field of echoedFields) {
    const value = formData.get(field);
    if (typeof value === "string") values[field] = value.slice(0, 2048);
  }
  return { ...result, values };
}
