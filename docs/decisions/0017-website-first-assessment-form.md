# 0017. Website first, contact details when the report is requested

- **Status:** Accepted
- **Date:** 2026-12-25
- **Decided by:** The founder approved the flow (items 1 to 4) on 2026-12-25. Items 5 to 7 are the engineering details that follow from it.

## Context

The UX/UI specification contradicted itself. Its section 6 puts contact capture after the results; its section 7 listed the name and email among the first fields. Decision 0012 (item 14) followed section 7, so visitors had to give their contact details before seeing anything.

The founder's intended flow is the one in section 6: it asks for less at the start, so more visitors try the assessment.

## Decision

1. **The form at `/assessment` asks for** the website address, type of business, country and language of the report. It asks for no name, email, objective or consent. A short note says so and links to the privacy policy.
2. **The results page shows the scores at once**, then offers the full report. That form asks for the name, business email, an optional objective and consent.
3. **The lead is created only when the report is requested**, with the status *Assessment Completed*. Only then is the report written and the team notified. An assessment nobody asks a report for costs no AI usage.
4. **An unclaimed assessment is deleted after 30 days**, with its website, scores and findings. The web worker's sweep does it every minute, and the visitor's page stops working at the same moment.
5. **Database rule.** `Assessment.expiresAt` is set exactly while the assessment has no lead and no organization (check constraint). The type of business and the country are kept on the assessment until the lead exists.
6. **One request, one lead.** The assessment row is locked while it is claimed, so a double click creates one lead. Only a scored, unexpired and unclaimed assessment can be claimed, by whoever has the private link.
7. **Limits.** The per-IP limits stay on the assessment form. The limit of 3 per day per email moves to the report request, which also has a per-IP limit of 10 per hour, the honeypot and Turnstile. The audit entry of an anonymous request holds the host but no IP address or user agent.

This replaces item 14 of decision 0012, and the part of its item 8 that promised the report to every visitor.

## Alternatives Considered

- Keeping the contact details first: every visitor who tries the tool becomes a lead, but fewer try it. Not chosen.
- Asking only for the email first: still a barrier before any value. Not chosen.
- Creating an empty lead for every assessment: fills the CRM with records nobody can contact. Not chosen.
- Keeping unclaimed results forever: data without a purpose. Not chosen.

## Consequences

- Fewer leads, each one having asked for a report. *Assessment Pending* is no longer set by the public form; the status stays for older leads and for the team.
- `/admin/assessments` also lists assessments without a lead, marked "Report not requested".
- A failed assessment creates no lead. The page offers a new assessment or the contact page instead of promising a reply.
- Without a per-email limit on the first form, the PageSpeed budget is protected by the per-IP limits, Turnstile (required in production), the 24-hour reuse and the daily budget of decision 0012.
- The raw PageSpeed output in object storage is a separate file that holds no contact details. It follows its own 90-day limit (decision 0012, item 7), also when the assessment was deleted earlier. The assessment worker deletes older files every day and when it starts.

## References

UX_UI_PRODUCT_SPECIFICATION.md sections 6 and 7; decision 0012 items 7, 8 and 14; decision 0013; SECURITY.md sections 4 and 12; DATABASE.md 4.3; ARCHITECTURE.md 6.1.
