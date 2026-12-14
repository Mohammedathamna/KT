# 0013. AI reports: first release

- **Status:** Accepted
- **Date:** 2026-12-14
- **Decided by:** Engineering proposal (milestone M5). The founder chose items 1, 5 and 7 and approved the whole decision on 2026-12-14.

## Context

Milestone M5 turns stored assessment findings into a written report for the visitor (ARCHITECTURE.md section 7, SECURITY.md sections 6 and 7, DATABASE.md 4.4). Those documents fix the safety rules: the model sees only stored findings and scores, the output follows a schema, every recommendation points to real findings, certain phrases are blocked, and report links are random, expiring and revocable. This decision records the choices they leave open. Content management, the other half of M5, follows DATABASE.md 4.6 and is recorded separately.

## Decision

1. **Provider: Anthropic Claude** through the official TypeScript SDK (`@anthropic-ai/sdk`), replacing OpenAI in ARCHITECTURE.md section 12 and PROJECT_FOUNDATION.md:
   - Model from `AI_MODEL`, default `claude-opus-5-5`, with `effort: "high"` (a report is reasoning over evidence, not a chat reply).
   - Structured outputs (`output_config.format` from a Zod schema); the SDK parses the reply and the web app validates it again.
   - Refusal fallback on the server (`fallbacks: "default"`), so a rare policy decline on one model is retried on another inside the same call.
   - `ANTHROPIC_API_KEY` exists only in the web worker's environment, created by the founder in the Claude Console. Data retention is set to the lowest level the account allows (SECURITY.md section 7).
2. **What the model receives:** the assessment's scores, the limitations, the business type, the report language, and each finding's ID, code, category, severity, title and description in that language, plus its evidence reduced to numbers, booleans and strings of at most 200 characters, all as one JSON data block. Never names, emails, the visitor's free-text objective, or any raw page content.
3. **Report schema (`report-2026.1`):** an executive summary; for each scored category a short summary and its issues (title, plain-language explanation, business impact, priority, finding IDs); a prioritized action list (now, next, later), each item with finding IDs; and "suggestions" kept apart from verified issues. Security observations get their own section and never feed the overall statement. The prompt version is stored with every report.
4. **Checks before a report is saved:** the schema, finding IDs that exist in that assessment (at least one per issue and action), and a list of blocked phrases in English and Arabic (for example "your website is secure", "guaranteed", "100% safe", «موقعك آمن», «مضمون»). One retry with the problem stated; then the report is `FAILED` and shown to the team.
5. **The team reviews every report before it is sent.** A report is generated automatically in the web worker (BullMQ queue `reports`) when a result is stored, and waits as `DRAFT`. In the admin, a team member with `reports.review` can read it next to the findings, edit any text, regenerate it, approve it and send it. Edits keep the AI version in `originalContent` (the correction-rate KPI). Sending creates the share link and emails it to the lead's primary contact in the report's language through the notifications queue; the assessment becomes `COMPLETED`. Every step is audited.
6. **Report links:** `/[locale]/reports/[token]`, 32 random bytes, only the SHA-256 hash stored, valid 30 days, revocable from the admin, view count kept, `noindex`, no referrer, no personal data on the page beyond the website's address.
7. **PDF:** a print layout of the report page and a "Download PDF" button that opens the browser's save-as-PDF. No PDF software on the server; Arabic and right-to-left text are drawn by the browser.
8. **Without an API key** (local development and CI), a built-in template writer produces the same report structure from the findings without any AI (`model: "template"`). Staging and production refuse to start the worker without `ANTHROPIC_API_KEY`.

## Alternatives Considered

- OpenAI, as first documented: the founder chose Claude. The safety design does not depend on the provider.
- Sending reports without review: faster, but the first reports should be read by a person.
- PDFs made on the server with a headless browser: a large new dependency to run and secure. Not chosen.
- Including the visitor's objective in the prompt: better tailoring, but free text may contain personal data and instructions. Not chosen for the first release.

## Consequences

- New web worker settings: `ANTHROPIC_API_KEY`, `AI_MODEL`. New dependency: `@anthropic-ai/sdk`.
- New tables AIReport and ReportShareLink (DATABASE.md 4.4); new permissions `reports.read` and `reports.review`.
- The results page keeps "your full report will be sent by email after review"; the email carries the report link.
- Each report costs one model call (two with the retry); regeneration is a deliberate team action.

## References

DEVELOPMENT_ROADMAP.md (M5); ARCHITECTURE.md sections 7 and 12; SECURITY.md sections 6 and 7; DATABASE.md 4.4; PROJECT_FOUNDATION.md module 3; decisions 0011 and 0012.
