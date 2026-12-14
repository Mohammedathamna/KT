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

export interface ReportReadyEmailInput {
  locale: "en" | "ar";
  name: string;
  host: string;
  reportUrl: string;
  expiresAt: Date;
}

/**
 * The visitor's email with the report link (decision 0013), in the report's language. The
 * link is the only way to the report; it expires and can be revoked.
 */
export function reportReadyEmail(input: ReportReadyEmailInput): EmailContent {
  const name = input.name.replace(/[\r\n]+/g, " ").slice(0, 120);
  const expires = new Intl.DateTimeFormat(input.locale === "ar" ? "ar" : "en", { dateStyle: "long", timeZone: "UTC" }).format(input.expiresAt);
  if (input.locale === "ar") {
    return {
      subject: `تقرير فحص موقع ${input.host} جاهز`,
      text: [
        `مرحبًا ${name}،`,
        ``,
        `راجع فريق Keep Track نتائج فحص موقع ${input.host}، وأصبح تقريرك جاهزًا:`,
        input.reportUrl,
        ``,
        `يعرض التقرير الملاحظات وأثرها وخطة بما يجب البدء به. يمكنك حفظه بصيغة PDF من الصفحة نفسها.`,
        `الرابط خاص بك وصالح حتى ${expires}. لا تشاركه إلا مع من تثق به.`,
        ``,
        `إذا أردت مساعدتنا في تنفيذ التحسينات، يكفي أن ترد على هذه الرسالة.`,
        ``,
        `فريق Keep Track`,
      ].join("\n"),
    };
  }
  return {
    subject: `Your assessment report for ${input.host} is ready`,
    text: [
      `Hello ${name},`,
      ``,
      `The Keep Track team has reviewed the assessment of ${input.host}, and your report is ready:`,
      input.reportUrl,
      ``,
      `It explains what we found, why it matters and what to do first. You can save it as a PDF from the page.`,
      `The link is personal and works until ${expires}. Share it only with people you trust.`,
      ``,
      `If you would like our help with the improvements, just reply to this email.`,
      ``,
      `The Keep Track team`,
    ].join("\n"),
  };
}
