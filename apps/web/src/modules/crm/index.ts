/**
 * CRM module: leads from the public forms and their management in the admin
 * (docs/DATABASE.md 4.2, decision 0011), proposals and lead conversion (decision 0015).
 */
export { isClosedStatus, isFollowUpOverdue, LEADS_PAGE_SIZE } from "./rules";
export { businessTypes, type LeadListQuery, leadListQuerySchema, type LeadStatus, leadStatuses } from "./schemas";
export { getLeadCountsByStatus, getLeadDetail, listLeads, submitLeadForm } from "./service";
export { type Currency, currencies, type ProposalStatus, proposalStatuses } from "./constants";
export { amountInputValue, amountMajor, canConvertLead, defaultValidUntil, isPastValidity, isProposalEditable, nextProposalStatuses, readScope } from "./proposal-rules";
export { getLeadForNewProposal, getProposal } from "./proposals";
export { ContactForm } from "./components/contact-form";
export { LeadAssignmentForm, LeadFollowUpForm, LeadNoteForm, LeadStatusForm } from "./components/lead-forms";
export { ConvertLeadForm, ProposalForm, type ProposalFormDefaults, ProposalStatusForm } from "./components/proposal-forms";
export { ProposalDocument } from "./components/proposal-document";
