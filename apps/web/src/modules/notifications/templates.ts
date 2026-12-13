/**
 * Email templates. Pure functions (tested). Team emails are in English, the team's
 * working language; customer emails (M4 onwards) follow the customer's language.
 * They never contain visitor contact details: the link opens the lead in the admin,
 * where access is checked.
 */

export interface EmailContent {
  subject: string;
  text: string;
}

export interface NewLeadEmailInput {
  leadId: string;
  source: string;
  businessType: string;
  locale: string;
  siteUrl: string;
}

const sourceLabels: Record<string, string> = {
  CONSULTATION: "Consultation request",
  CONTACT_FORM: "Contact form message",
  ASSESSMENT_FORM: "Assessment request",
};

const businessTypeLabels: Record<string, string> = {
  ECOMMERCE: "E-commerce",
  SERVICE_BUSINESS: "Service business",
  OTHER: "Other",
};

export function newLeadEmail(input: NewLeadEmailInput): EmailContent {
  const source = sourceLabels[input.source] ?? input.source;
  const businessType = businessTypeLabels[input.businessType] ?? input.businessType;
  const link = `${input.siteUrl}/admin/leads/${input.leadId}`;
  return {
    subject: `New lead: ${source}`,
    text: [
      `A new lead arrived on the Keep Track website.`,
      ``,
      `Type: ${source}`,
      `Business type: ${businessType}`,
      `Language: ${input.locale === "ar" ? "Arabic" : "English"}`,
      ``,
      `Open it in the admin: ${link}`,
    ].join("\n"),
  };
}
