/**
 * CRM module: leads from the public forms and their management in the admin
 * (docs/DATABASE.md 4.2, decision 0011).
 */
export { isClosedStatus, isFollowUpOverdue, LEADS_PAGE_SIZE } from "./rules";
export { businessTypes, type LeadListQuery, leadListQuerySchema, type LeadStatus, leadStatuses } from "./schemas";
export { getLeadDetail, listLeads, submitLeadForm } from "./service";
export { ContactForm } from "./components/contact-form";
export { LeadAssignmentForm, LeadFollowUpForm, LeadNoteForm, LeadStatusForm } from "./components/lead-forms";
