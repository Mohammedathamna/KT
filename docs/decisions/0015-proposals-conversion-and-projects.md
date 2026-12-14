# 0015. Proposals, lead conversion and projects (first release)

- **Status:** Accepted
- **Date:** 2026-12-14
- **Decided by:** Engineering proposal (milestone M6). The founder chose the printed proposal, link-only deliverables and the four currencies, and approved the decision on 2026-12-14.

## Context

Milestone M6 (DEVELOPMENT_ROADMAP.md) adds the sales and delivery side of the admin:
- proposals linked to leads;
- converting a won lead into a customer organization;
- projects with milestones, tasks, deliverables and internal notes;
- an admin overview.

DATABASE.md 4.5 sketches the tables. Two documents disagreed on where proposals belong:
- DATABASE.md section 6 places them in the CRM;
- the module table in ARCHITECTURE.md placed them in `projects`.

The customer portal, which would let a customer see proposals and projects, is Phase 3. File storage is not chosen yet, because the hosting provider is open (roadmap section 5).

## Decision

1. **Proposals belong to the CRM module** and to one lead, as in DATABASE.md. The module table in ARCHITECTURE.md is corrected.
   - A proposal is written in **one language** (`locale`, the lead's language by default), not in both. It goes to one person.
   - `scope` is json: a summary, a list of scope items (one per line) and optional notes, for example payment terms.
   - One total amount: `amountMinor` (integer) with `currency`, one of **USD, SAR, AED, JOD**. JOD has three decimal places, the others two. The total is at most 1,000,000 in the main unit.
   - `validUntil` is a date.
2. **Delivery is a printed page.** There is no public link and no email in M6.
   - The admin shows the proposal as a document in its own language and direction, and the browser prints it to PDF (as in decision 0013, item 7).
   - The team sends the PDF itself, then records what happened.
3. **Status follows fixed steps:** DRAFT → SENT → ACCEPTED, REJECTED or EXPIRED.
   - Only a DRAFT can be edited, so the record matches what was sent.
   - Marking SENT sets `sentAt`. It also moves the lead to *Proposal Sent* if the lead is earlier in the pipeline (New to Qualified).
   - Marking ACCEPTED sets `decidedAt` and moves the lead to *Won*.
   - Every change is audited and written to the lead's history.
   - EXPIRED is set by hand; the page warns when `validUntil` has passed.
4. **Conversion** is an explicit action on a lead with status *Won* (`crm.write`). One transaction:
   - creates an `Organization` (type CUSTOMER, name, optional country, default language) with `convertedFromLeadId`;
   - sets `organizationId` on the lead's websites, assessments and proposals, keeping `leadId` for history.
   - `convertedFromLeadId` is unique, so a lead converts once, even when two people click at the same time.
   - The audit log gets `lead.converted`, `organization.created` and one `ownership.changed` entry per moved website, assessment and proposal. Each of these holds the lead it came from and the organization it went to.
   - No customer user accounts are created: customer sign-in comes with the portal (Phase 3).
5. **Projects are a new module, `projects`.** They need the new permissions `projects.read` and `projects.write`.
   - A project belongs to an organization. It may name one of that organization's accepted proposals.
   - It is started from the converted lead's page.
   - Milestones and tasks are added and moved through their statuses (no deletion in M6).
   - **New tasks are internal by default** (`isInternal = true`). Nothing is shown to a customer until the portal exists, and showing must be a conscious choice.
   - Setting a project to COMPLETED sets `completedAt`.
   - Changes to the project and its milestones, tasks and deliverables are audited (`project.*`). Notes, like lead notes, are only in the project's history.
6. **Deliverables are links only.**
   - Each has a title and an `https` URL, for example a shared drive, a design file or a staging website.
   - Links open with `rel="noopener noreferrer"`.
   - A deliverable can be removed, which is audited. `visibleToCustomer` defaults to false.
   - `storageKey` and file uploads wait for the storage decision.
7. **The admin home becomes an overview:**
   - leads by status;
   - assessments in the last seven days (a rolling window, the same in every time zone);
   - active projects (every status except COMPLETED and CANCELLED).
   Each part appears only for team members with the matching read permission.

## Alternatives Considered

- A proposal link sent by email, like reports: a new public page and attack surface before customers can sign in. Rejected by the founder for now.
- Bilingual proposals: twice the writing for a document read by one person.
- Line-item prices: not needed for the fixed-scope offers made now. The total and the scope list are enough.
- File uploads for deliverables: they need object storage, upload scanning and size limits, which wait for the hosting decision.
- Converting automatically when a proposal is accepted: the organization's name and country should be checked by a person.

## Consequences

- The path from a form submission to an active project runs entirely in the admin.
- Websites and assessments of a converted lead now belong to an organization. This is ready for the customer portal and its data isolation (DATABASE.md section 2).
- New assessments requested later through the public form by the same person create a new lead. Linking them to the existing organization is left for later.
- Expiry of proposals is manual. An automatic job can come later.
- Follow-up: file deliverables after the storage decision; customer visibility in Phase 3.

## References

- DEVELOPMENT_ROADMAP.md, M6
- DATABASE.md sections 2, 4.1 and 4.5
- SECURITY.md section 11 (audit log)
- Decisions 0011 (admin and permissions) and 0013 (print to PDF)
