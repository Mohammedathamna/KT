/**
 * Form field names shared by the browser form and the server. Kept apart from rules.ts, which
 * uses node:crypto: importing that file into a client component would ship a crypto polyfill
 * (about 130 KB compressed) to every visitor of the assessment page.
 */
export const HONEYPOT_FIELD = "website_confirm";

/** Longest internal note on a host opt-out entry (SECURITY.md section 4). */
export const OPT_OUT_NOTE_MAX = 500;
