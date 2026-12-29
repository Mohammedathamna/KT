import { createHash, randomBytes } from "node:crypto";
import type { ModelReport, ReportContent } from "./schemas";

/**
 * Pure rules of the reports module (decision 0013): what the model receives, the checks a
 * report must pass before it is saved, and share-link tokens. No database, no network.
 */

export const PROMPT_VERSION = "report-prompt-2026.1";
export const LINK_VALID_DAYS = 30;
export const REPORTS_PAGE_SIZE = 25;

/** A worker keeps its lease alive while it works; without it, others may take over after this long. */
export const LEASE_MS = 5 * 60 * 1000;
/** Queued this long ago and still waiting: the job may be lost, so it is queued again (same job ID). */
export const REQUEUE_AFTER_MS = 15 * 60 * 1000;
/** After this many starts the work is given up and shown to the team. */
export const MAX_WORK_ATTEMPTS = 8;
/** How far back the sweep looks for requested reports that were never started. */
export const UNWRITTEN_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/** Why an approved report was not sent (stored in failureReason, translated in the admin). */
export const sendProblems = ["email_uncertain", "email_failed", "no_contact"] as const;
export type SendProblem = (typeof sendProblems)[number];

export function sendProblemOf(reason: string | null): SendProblem | null {
  return sendProblems.find((problem) => problem === reason) ?? null;
}

/** What the admin shows about a report's waiting work (decision 0018). */
export type WorkState = "none" | "running" | "queued" | "waiting" | "stopped";

export function workState(
  report: { status: string; workRequestedAt: Date | null; workQueuedAt: Date | null; leaseUntil: Date | null },
  now: Date,
): WorkState {
  if (report.status !== "GENERATING" && report.status !== "APPROVED") return "none";
  if (!report.workRequestedAt) return "stopped";
  if (report.leaseUntil && report.leaseUntil > now) return "running";
  return report.workQueuedAt ? "queued" : "waiting";
}

/**
 * Whether a failed sendMail() certainly did not deliver the message. Only then may it be sent
 * again by itself: a connection lost after the message data may hide a delivered email.
 */
export function certainlyNotSent(error: unknown): boolean {
  const { responseCode, command, code } = (error ?? {}) as { responseCode?: unknown; command?: unknown; code?: unknown };
  if (typeof responseCode === "number" && responseCode >= 400) return true;
  if (code === "EDNS" || code === "ECONNREFUSED" || code === "EAUTH" || code === "EENVELOPE") return true;
  return typeof command === "string" && /^(CONN|EHLO|HELO|STARTTLS|AUTH|MAIL FROM|RCPT TO)/.test(command);
}

export type Locale = "en" | "ar";
type Bilingual = { en?: string; ar?: string };

/** What a report is written from: stored scores and findings only (SECURITY.md section 7). */
export interface ReportSource {
  locale: Locale;
  host: string;
  businessType: string;
  overallScore: number | null;
  isPartial: boolean;
  measuredAt: Date | null;
  categories: { category: string; score: number | null; status: string; weight: number }[];
  limitations: { checked?: string[]; unavailable?: string[]; notes?: string[] };
  findings: { id: string; code: string; category: string; severity: string; title: unknown; description: unknown; evidence: unknown }[];
}

/** Evidence reduced to numbers, booleans and short strings: no page content reaches the model. */
export function reduceEvidence(evidence: unknown): Record<string, string | number | boolean | (string | number)[]> {
  const out: Record<string, string | number | boolean | (string | number)[]> = {};
  if (!evidence || typeof evidence !== "object" || Array.isArray(evidence)) return out;
  for (const [key, value] of Object.entries(evidence as Record<string, unknown>).slice(0, 12)) {
    const safeKey = key.slice(0, 40);
    if (typeof value === "number" && Number.isFinite(value)) out[safeKey] = value;
    else if (typeof value === "boolean") out[safeKey] = value;
    else if (typeof value === "string") out[safeKey] = clip(value, 200);
    else if (Array.isArray(value)) {
      const items = value
        .filter((item): item is string | number => typeof item === "string" || (typeof item === "number" && Number.isFinite(item)))
        .slice(0, 5)
        .map((item) => (typeof item === "string" ? clip(item, 200) : item));
      if (items.length > 0) out[safeKey] = items;
    }
  }
  return out;
}

function clip(text: string, max: number): string {
  // Control characters out; one line; limited length.
  const clean = text.replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function pick(text: unknown, locale: Locale): string {
  const value = (text ?? {}) as Bilingual;
  return clip(value[locale] ?? value.en ?? "", 400);
}

const severityOrder: Record<string, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3, INFO: 4 };

/** Findings in a stable order (category, severity, code), each with its short reference. */
export function orderedFindings(source: ReportSource) {
  return [...source.findings]
    .sort(
      (a, b) =>
        a.category.localeCompare(b.category) || (severityOrder[a.severity] ?? 9) - (severityOrder[b.severity] ?? 9) || a.code.localeCompare(b.code),
    )
    .map((finding, index) => ({ ...finding, ref: `F${index + 1}` }));
}

/** The JSON data block sent to the model, and the map from short references to finding IDs. */
export function buildModelInput(source: ReportSource): { data: string; refs: Map<string, { id: string; category: string }> } {
  const findings = orderedFindings(source);
  const refs = new Map(findings.map((finding) => [finding.ref, { id: finding.id, category: finding.category }]));
  const data = {
    reportLanguage: source.locale === "ar" ? "Arabic" : "English",
    website: source.host,
    businessType: source.businessType,
    measuredAt: source.measuredAt?.toISOString().slice(0, 10) ?? null,
    overallScore: source.overallScore,
    overallScoreIsPartial: source.isPartial,
    categories: source.categories.map(({ category, score, status, weight }) => ({ category, score, status, weight })),
    limitations: {
      checked: source.limitations.checked ?? [],
      unavailable: source.limitations.unavailable ?? [],
      notes: source.limitations.notes ?? [],
    },
    findings: findings.map((finding) => ({
      ref: finding.ref,
      code: finding.code,
      category: finding.category,
      severity: finding.severity,
      title: pick(finding.title, source.locale),
      description: pick(finding.description, source.locale),
      evidence: reduceEvidence(finding.evidence),
    })),
  };
  return { data: JSON.stringify(data), refs };
}

/**
 * Statements a report must never make (SECURITY.md section 7): claims of security, guarantees
 * and invented certainty. Matched case-insensitively; Arabic matched without diacritics.
 */
const blockedPatterns: RegExp[] = [
  /\b(?:website|site|page|it)\s+is\s+(?:fully\s+|completely\s+|totally\s+|now\s+)?(?:secure|safe|hack-?proof|protected)\b/i,
  /\b(?:fully|completely|totally|100%)\s+(?:secure|safe|protected)\b/i,
  /\b(?:we|keep track)\s+guarantees?\b/i,
  /\bguaranteed\s+(?:to|results?|ranking|traffic|sales)\b/i,
  /\bno\s+(?:security\s+)?vulnerabilities\b/i,
  /\b(?:unhackable|hack-?proof|bullet-?proof)\b/i,
  /موقعك\s+آمن/,
  /الموقع\s+آمن/,
  /آمن\s+(?:تمام|بالكامل|كليا|100)/,
  /نضمن/,
  /مضمون/,
  /خال[يٍ]?\s+من\s+(?:الثغرات|المخاطر)/,
];

export function findBlockedPhrases(text: string): string[] {
  const normalized = text.replace(/[ً-ْـ]/g, "");
  return blockedPatterns.filter((pattern) => pattern.test(normalized)).map((pattern) => pattern.source);
}

const limits = { title: 160, text: 1500, executiveSummary: 2000, issuesPerCategory: 10, observations: 10, actions: 15, suggestions: 8 } as const;

export type ReportCheck = { ok: true; content: ReportContent } | { ok: false; problems: string[] };

/**
 * Checks a model report and turns short references into finding IDs: every reference exists,
 * every issue, observation and action has one, issues point to scored findings and security
 * observations to security findings, sizes stay within limits, and no blocked phrase appears.
 */
export function checkModelReport(report: ModelReport, refs: Map<string, { id: string; category: string }>, measured: string[]): ReportCheck {
  const problems: string[] = [];
  const resolve = (list: string[], where: string, allowed: (category: string) => boolean) => {
    if (list.length === 0) problems.push(`${where}: no finding reference`);
    return [
      ...new Set(
        list.flatMap((ref) => {
          const found = refs.get(ref.trim());
          if (!found) {
            problems.push(`${where}: unknown finding reference ${ref.slice(0, 10)}`);
            return [];
          }
          if (!allowed(found.category)) problems.push(`${where}: reference ${ref} is from category ${found.category}`);
          return [found.id];
        }),
      ),
    ];
  };
  const scored = (category: string) => category !== "SECURITY" && category !== "TECHNOLOGY";
  const length = (text: string, max: number, where: string) => {
    if (!text.trim()) problems.push(`${where}: empty`);
    if (text.length > max) problems.push(`${where}: longer than ${max} characters`);
  };

  length(report.executiveSummary, limits.executiveSummary, "executiveSummary");
  const seen = new Set<string>();
  report.categories.forEach((entry, index) => {
    const where = `categories[${index}]`;
    if (!measured.includes(entry.category)) problems.push(`${where}: category ${entry.category} was not measured`);
    if (seen.has(entry.category)) problems.push(`${where}: category ${entry.category} appears twice`);
    seen.add(entry.category);
    length(entry.summary, limits.text, `${where}.summary`);
    if (entry.issues.length > limits.issuesPerCategory) problems.push(`${where}: too many issues`);
  });
  if (report.security.observations.length > limits.observations) problems.push("security: too many observations");
  length(report.security.summary, limits.text, "security.summary");
  if (report.actions.length > limits.actions) problems.push("actions: too many");
  if (report.suggestions.length > limits.suggestions) problems.push("suggestions: too many");

  const content: ReportContent = {
    executiveSummary: report.executiveSummary.trim(),
    categories: report.categories.map((entry, index) => ({
      category: entry.category,
      summary: entry.summary.trim(),
      issues: entry.issues.map((issue, issueIndex) => {
        const where = `categories[${index}].issues[${issueIndex}]`;
        length(issue.title, limits.title, `${where}.title`);
        length(issue.explanation, limits.text, `${where}.explanation`);
        length(issue.businessImpact, limits.text, `${where}.businessImpact`);
        return { ...trimAll(issue), findingRefs: resolve(issue.findingRefs, where, scored) };
      }),
    })),
    security: {
      summary: report.security.summary.trim(),
      observations: report.security.observations.map((item, index) => {
        const where = `security.observations[${index}]`;
        length(item.title, limits.title, `${where}.title`);
        length(item.explanation, limits.text, `${where}.explanation`);
        return { ...trimAll(item), findingRefs: resolve(item.findingRefs, where, (category) => category === "SECURITY") };
      }),
    },
    actions: report.actions.map((action, index) => {
      const where = `actions[${index}]`;
      length(action.title, limits.title, `${where}.title`);
      length(action.description, limits.text, `${where}.description`);
      return { ...trimAll(action), findingRefs: resolve(action.findingRefs, where, () => true) };
    }),
    suggestions: report.suggestions.map((item, index) => {
      length(item.title, limits.title, `suggestions[${index}].title`);
      length(item.description, limits.text, `suggestions[${index}].description`);
      return trimAll(item);
    }),
  };

  const blocked = findBlockedPhrases(allText(content));
  if (blocked.length > 0) problems.push(`blocked phrase (${blocked.length})`);
  return problems.length > 0 ? { ok: false, problems } : { ok: true, content };
}

function trimAll<T extends Record<string, unknown>>(item: T): T {
  return Object.fromEntries(Object.entries(item).map(([key, value]) => [key, typeof value === "string" ? value.trim() : value])) as T;
}

/** Every text of a report, for the blocked-phrase check (also run on the team's edits). */
export function allText(content: ReportContent): string {
  return [
    content.executiveSummary,
    ...content.categories.flatMap((entry) => [entry.summary, ...entry.issues.flatMap((issue) => [issue.title, issue.explanation, issue.businessImpact])]),
    content.security.summary,
    ...content.security.observations.flatMap((item) => [item.title, item.explanation]),
    ...content.actions.flatMap((action) => [action.title, action.description]),
    ...content.suggestions.flatMap((item) => [item.title, item.description]),
  ].join("\n");
}

/**
 * Applies the team's edits from the review form. Field names follow the content's paths
 * (for example `categories.0.issues.1.title`); finding references and structure never change.
 */
export function applyEdits(content: ReportContent, values: Record<string, unknown>): ReportContent {
  const text = (name: string, current: string) => {
    const value = values[name];
    return typeof value === "string" ? value.replace(/\r\n/g, "\n").trim() : current;
  };
  return {
    executiveSummary: text("executiveSummary", content.executiveSummary),
    categories: content.categories.map((entry, i) => ({
      ...entry,
      summary: text(`categories.${i}.summary`, entry.summary),
      issues: entry.issues.map((issue, j) => ({
        ...issue,
        title: text(`categories.${i}.issues.${j}.title`, issue.title),
        explanation: text(`categories.${i}.issues.${j}.explanation`, issue.explanation),
        businessImpact: text(`categories.${i}.issues.${j}.businessImpact`, issue.businessImpact),
      })),
    })),
    security: {
      summary: text("security.summary", content.security.summary),
      observations: content.security.observations.map((item, i) => ({
        ...item,
        title: text(`security.observations.${i}.title`, item.title),
        explanation: text(`security.observations.${i}.explanation`, item.explanation),
      })),
    },
    actions: content.actions.map((action, i) => ({
      ...action,
      title: text(`actions.${i}.title`, action.title),
      description: text(`actions.${i}.description`, action.description),
    })),
    suggestions: content.suggestions.map((item, i) => ({
      title: text(`suggestions.${i}.title`, item.title),
      description: text(`suggestions.${i}.description`, item.description),
    })),
  };
}

/** Share-link token: 32 random bytes (SECURITY.md section 6); only the hash is stored. */
export function createShareToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashShareToken(token) };
}

export function hashShareToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function isWellFormedShareToken(value: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(value);
}

export function linkExpiry(from: Date): Date {
  return new Date(from.getTime() + LINK_VALID_DAYS * 24 * 60 * 60 * 1000);
}
