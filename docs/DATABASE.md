# Keep Track — Database Design

**Document Version:** 1.0
**Status:** Approved (founder, 2026-12-25)
**Database:** PostgreSQL 16
**Access:** Prisma (apps/web) — the only owner of the schema
**Related:** ARCHITECTURE.md, SECURITY.md

---

# 1. Principles

1. Prisma migrations are the only way to change the schema.
2. The assessment service never connects to this database.
3. Every record that belongs to a customer has an explicit owner.
4. Keep Track's own team is not an organization. Its access comes from platform roles.
5. Primary keys are UUIDs (v7, time-ordered). Public links use separate random tokens, never IDs.
6. Every table has `createdAt` and `updatedAt`. Business records that people may need to restore use `deletedAt` (soft delete).
7. Money is stored in minor units (integer) with an ISO currency code.
8. Timestamps are stored in UTC.

# 2. Ownership Model

There are three kinds of data:

| Kind | Owner | Examples | Who can access |
|---|---|---|---|
| Platform data | Keep Track (no organization) | Services, case studies, insights, leads, proposals, audit log | Platform roles only (content is also public when published) |
| Pre-customer data | A Lead, once the visitor requests the report; until then nobody (deleted after 30 days, decision 0017) | Websites and assessments requested from the public form | Platform roles; the visitor through the report token |
| Customer data | An Organization | Websites, assessments, reports, projects after conversion | Platform roles and that organization's members |

`Website` and `Assessment` have both `leadId` and `organizationId`. A check constraint on `Assessment` requires **at least one** to be set, or else `expiresAt`: a scan whose visitor has not requested the report has no owner and is deleted after 30 days, together with its website (decision 0017). When a lead becomes a customer, `organizationId` is filled in and `leadId` is kept for history.

Organization isolation is enforced in two places:
1. **Repositories:** every query on customer data takes an access context and adds `organizationId` automatically (a Prisma client extension). A repository function without a context cannot be called from portal code.
2. **Database (Phase 3, before the portal goes live):** PostgreSQL row-level security on customer tables, as a second line of defense.

# 3. Entity Overview

```
User ─┬─ platformRole (SUPER_ADMIN | STAFF | none)
      └─< OrganizationMember >─ Organization ─< Subscription (Phase 4)
                                     │
Lead ─< Contact                       │
  │ ─< Activity                       │
  │                                   │
  └──────< Website >──────────────────┘   (owned by Lead or Organization)
              │
              └─< Assessment ─< AssessmentCategoryScore
                      │      ─< AssessmentFinding
                      │      ─< AssessmentArtifact (raw output in object storage)
                      └─< AIReport ─< ReportShareLink

Lead ─< Proposal ─ Project ─< ProjectMilestone
                       │  ─< ProjectTask
                       └─< Deliverable

Service, CaseStudy, InsightPost  (bilingual content, platform data)
Notification, AuditLog, UsageRecord
```

# 4. Entities

Only the main fields are listed. Types follow Prisma.

## 4.1 Identity

**User**
| Field | Type | Notes |
|---|---|---|
| id | uuid | |
| email | string | unique, stored lowercase |
| name | string | |
| locale | enum `en \| ar` | preferred language |
| platformRole | enum `SUPER_ADMIN \| STAFF` nullable | null = not part of the Keep Track team |
| emailVerified | boolean | |
| image | string nullable | |
| twoFactorEnabled | boolean | true once TOTP is confirmed; required for platform roles to open /admin |
| lastLoginAt | datetime nullable | |
| disabledAt | datetime nullable | |

**StaffPermission** — fine-grained permissions for STAFF (for example `crm.write`, `projects.write`, `content.publish`; `assessments.write` manages the host opt-out list). SUPER_ADMIN has all of them.

**Organization**
| Field | Type | Notes |
|---|---|---|
| id | uuid | |
| name | string | |
| type | enum `CUSTOMER \| AGENCY` | AGENCY is used from Phase 4 |
| country | string | ISO 3166-1 alpha-2 |
| defaultLocale | enum | |
| convertedFromLeadId | uuid nullable | |

**OrganizationMember** — `userId`, `organizationId`, `role` (`OWNER \| MEMBER`), unique on (userId, organizationId).

**Session, Account, Verification, TwoFactor** — as required by Better Auth (decision 0011). The password (argon2id) is on the `Account` with `providerId = "credential"`, not on the User. `TwoFactor` holds the TOTP secret and the backup codes, both encrypted with `BETTER_AUTH_SECRET`. Session tokens are stored and sent only in an `HttpOnly` cookie.

## 4.2 CRM

**Lead**
| Field | Type | Notes |
|---|---|---|
| id | uuid | |
| status | enum | NEW, ASSESSMENT_PENDING, ASSESSMENT_COMPLETED, CONTACTED, QUALIFIED, PROPOSAL_SENT, NEGOTIATION, WON, LOST |
| source | enum | ASSESSMENT_FORM, CONTACT_FORM, CONSULTATION, REFERRAL, MANUAL, OTHER |
| businessName | string nullable | |
| businessType | enum | ECOMMERCE, SERVICE_BUSINESS, OTHER |
| country | string nullable | optional on the contact form (decision 0011) |
| locale | enum | |
| objective | text nullable | the visitor's message |
| assignedToId | uuid nullable | User with a platform role |
| lostReason | string nullable | |
| nextFollowUpAt | datetime nullable | for reminders |
| consentAt | datetime | when the visitor accepted the privacy notice |

**Contact** — person at a lead: `name`, `email`, `phone` (nullable), `role`, `isPrimary`.

**Activity** — history of a lead: `type` (NOTE, EMAIL, CALL, MEETING, STATUS_CHANGE, SYSTEM), `body`, `metadata` (json, for example `{from, to}` of a status change), `authorId`, `occurredAt`. A lead is created with a SYSTEM activity; every status change adds a STATUS_CHANGE activity and an audit log entry in the same transaction.

## 4.3 Websites and Assessments

**Website**
| Field | Type | Notes |
|---|---|---|
| id | uuid | |
| leadId | uuid nullable | |
| organizationId | uuid nullable | both empty only while its assessment is unclaimed |
| inputUrl | string | as typed by the user |
| normalizedUrl | string | scheme + lowercase host + path |
| host | string | indexed |

Created in M4 (decision 0012, migration `20261214120000_websites_and_assessments`). The two "owner" checks and the 0–100 score ranges are check constraints in the migration.

**Assessment**
| Field | Type | Notes |
|---|---|---|
| id | uuid | |
| websiteId | uuid | |
| leadId / organizationId | uuid nullable | copied from Website for simpler isolation |
| tier | enum | AUTOMATED, HUMAN_REVIEWED, PAID_DETAILED |
| status | enum | QUEUED, RUNNING, SCORED, REPORTING, COMPLETED, FAILED, CANCELLED |
| use | enum | PUBLIC, STAFF: decides the PageSpeed budget in the assessment service |
| locale | enum | language of the report |
| requestedById | uuid nullable | null for public requests |
| overallScore | int nullable | 0–100 |
| isPartial | boolean | true if a category could not be measured |
| scoringVersion | string | for example `2026.1` |
| engineVersion | string | assessment service version |
| measuredAt | datetime nullable | |
| failureCode | string nullable | for example URL_BLOCKED, TIMEOUT, UNREACHABLE |
| limitations | json | what was and was not checked, shown to the user |
| accessTokenHash | char(64) unique | SHA-256 of the random token in the visitor's status page address |
| finalUrl | string nullable | after redirects |
| signals | json | engine signals: PageSpeed latency and errors, lab and field LCP |
| hostingCountry | char(2) nullable | from DB-IP Lite; a signal, not shown to visitors |
| resultAttempt | int nullable | callback attempt stored; a repeated delivery changes nothing |
| businessType / country | nullable | from the public form; copied to the lead when the report is requested |
| expiresAt | datetime nullable | set exactly while leadId and organizationId are both empty (check); deleted after this date |
| reusedFromId | uuid nullable | set when a public result for the same address within 24 hours was copied |
| queuedAt / submittedAt / lastPolledAt | datetime | submittedAt null: the worker sends the job again; lastPolledAt: fallback polling |

**AssessmentCategoryScore** — `assessmentId`, `category` (PERFORMANCE, SEO, ACCESSIBILITY, MOBILE, TECHNICAL_QUALITY), `score` (nullable), `weight`, `status` (MEASURED, UNAVAILABLE). Unique on (assessmentId, category).

**AssessmentFinding**
| Field | Type | Notes |
|---|---|---|
| id | uuid | referenced by AI reports |
| assessmentId | uuid | |
| category | enum | the five scored categories, plus SECURITY and TECHNOLOGY (not scored) |
| code | string | stable rule ID, for example `seo.missing_meta_description` |
| severity | enum | CRITICAL, HIGH, MEDIUM, LOW, INFO |
| title / description | json | `{ en, ar }` |
| evidence | json | measured values, affected URLs, tool, source |
| source | string | pagespeed, html, links, security_headers... |

**AssessmentArtifact** — `assessmentId`, `kind`, `storageKey`, `sha256`, `sizeBytes`, `expiresAt`. Points to raw output in object storage.

**ScanOptOut** (M7, migration `20261216090000_scan_opt_out`) — websites whose owners asked not to be assessed (SECURITY.md section 4).
- Fields: `host` (unique), an optional internal `note` of at most 500 characters, `createdById`, `createdAt`.
- `host` is lowercase and without `www.` (a CHECK constraint). An entry also covers its subdomains.
- Adding and removing an entry are in the audit log (`scan_opt_out.added`, `scan_opt_out.removed`).

## 4.4 Reports

**AIReport**
| Field | Type | Notes |
|---|---|---|
| id | uuid | |
| assessmentId | uuid | |
| locale | enum | |
| status | enum | GENERATING, DRAFT, APPROVED, SENT, FAILED |
| content | json | validated structured output |
| model / promptVersion | string | |
| generatedAt | datetime | |
| editedById / editedAt | nullable | staff edits before sending |
| originalContent | json nullable | AI version before edits (to measure corrections) |
| usage | json | input and output tokens and attempts (cost tracking) |
| failureReason | string nullable | the check that failed; never model output or personal data |
| approvedById / approvedAt / sentAt | nullable | review and sending |
| workRequestedAt / workRequestedById | nullable | writing or sending still to do (decision 0018); null when done or given up |
| workQueuedAt / workAttempts | | last handed to the queue; how often a worker started it |
| leaseToken / leaseUntil | nullable | the worker doing it now |
| deliveryStartedAt | nullable | set just before the email is sent; still set without SENT means nobody knows whether it went out |

Created in M5 (decision 0013, migration `20261214150000_ai_reports`). One report per assessment (unique `assessmentId`), in the assessment's language; regenerating replaces the content. `model` is the Claude model that answered, or `template` for the built-in writer.

**ReportShareLink** — `reportId`, `tokenHash` (only the SHA-256 of the token is stored), `expiresAt`, `revokedAt`, `viewCount`, `lastViewedAt`. Sending a report again revokes the previous link and creates a new one.

## 4.5 Sales and Projects

**Proposal** — `leadId`, `organizationId` (nullable), `title`, `scope` (json, bilingual), `amountMinor`, `currency`, `status` (DRAFT, SENT, ACCEPTED, REJECTED, EXPIRED), `validUntil`, `sentAt`.

**Project** — `organizationId` (required), `proposalId` (nullable), `name`, `status` (PLANNED, IN_PROGRESS, ON_HOLD, IN_REVIEW, COMPLETED, CANCELLED), `startDate`, `targetDate`, `completedAt`, `ownerId` (staff).

**ProjectMilestone** — `projectId`, `title`, `dueDate`, `status`, `order`.

**ProjectTask** — `projectId`, `milestoneId` (nullable), `title`, `status` (TODO, IN_PROGRESS, DONE), `assigneeId`, `dueDate`, `isInternal` (hidden from the customer portal when true).

**Deliverable** — `projectId`, `title`, `storageKey` or `url`, `visibleToCustomer`.

**ProjectNote** — internal notes, never visible to customers.

Since M6 (decision 0015, migration `20261215090000_projects`):
- `Organization.convertedFromLeadId` is unique, with a foreign key to `Lead`, so a lead converts once.
- **Proposal** is written in one language: `locale`. `scope` is `{ summary, items: string[], notes }` in that language. It also has `decidedAt` (accepted, rejected or expired) and `createdById`.
  - `currency` is an enum: USD, SAR, AED, JOD (JOD in fils, 1/1000).
  - A CHECK keeps `amountMinor` between 0 and 1,000,000,000.
- `MilestoneStatus` is PLANNED, IN_PROGRESS, DONE.
- `ProjectTask.isInternal` defaults to **true**.
- **Deliverable** has `url` only (a CHECK requires `https://`) and `visibleToCustomer` (default false). `storageKey` waits for the file storage decision.
- `ProjectNote` has `authorId`.
- A `Project` cannot be deleted while its organization exists (`ON DELETE RESTRICT` on the organization).

## 4.6 Content (bilingual)

Content tables have a main table and a translation table:

```
Service ─< ServiceTranslation (locale, title, slug, summary, body, seoTitle, seoDescription)
CaseStudy ─< CaseStudyTranslation
InsightPost ─< InsightPostTranslation
```

- Unique on (locale, slug).
- **CaseStudy.kind** is required: `CLIENT_PROJECT`, `CONCEPT`, or `INTERNAL_DEMO`. The website shows a label for every kind except CLIENT_PROJECT.
- **CaseStudy.clientPermissionAt** is required when kind is `CLIENT_PROJECT`.
- **CaseStudy.measuredOutcomes** (json) can be filled only with a measurement date and source.
- Status: DRAFT, PUBLISHED, ARCHIVED, with `publishedAt`.
- Database CHECK constraints (in the migration, since Prisma does not model them): a `CLIENT_PROJECT` needs `clientPermissionAt`; `PUBLISHED` needs `publishedAt`.
- Bodies are plain text; paragraphs are separated by a blank line. No HTML is stored or rendered.
- Since M2: `CaseStudy` and `InsightPost` with their translation tables.
- Since M5 (decision 0014, migration `20261214180000_services`): `Service` (one row per fixed key of decision 0008) and `ServiceTranslation` (`title`, `summary`, `intro`, `deliverables` json of three lines, `includes` json of four `{ title, body }`, `audience`, `seoTitle`, `seoDescription`; unique on (serviceId, locale)). No slug: the routes are fixed. The seed copies the catalog text once; the pages fall back to the catalogs for a missing or incomplete row.
- All content is edited at `/admin/content` (permission `content.write`). A language left empty in the form is removed from that item; items are archived, never deleted.

## 4.7 System

**Notification** — `userId`, `type`, `payload`, `readAt`, `channel` (EMAIL, IN_APP), `sentAt`.

**AuditLog** — append-only.
| Field | Type | Notes |
|---|---|---|
| id | uuid | |
| actorId | uuid nullable | null for system actions |
| action | string | for example `lead.status_changed`, `report.sent`, `user.role_changed` |
| targetType / targetId | string / uuid | |
| organizationId | uuid nullable | |
| metadata | json | before/after values, without secrets |
| ip / userAgent | string nullable | |
| createdAt | datetime | |

The application's database user has no UPDATE or DELETE permission on this table.

## 4.8 SaaS (designed now, activated in Phase 4)

**Plan** — `code`, `name` (bilingual), `assessmentQuota`, `seats`, `priceMinor`, `currency`, `interval`.
**Subscription** — `organizationId`, `planId`, `status`, `currentPeriodStart`, `currentPeriodEnd`, `provider`, `providerRef`.
**UsageRecord** — `organizationId`, `metric` (ASSESSMENT_RUN, API_CALL), `quantity`, `occurredAt`.

These tables can be created in the first migration but are not used by any code path until Phase 4.

# 5. Indexes (initial)

- Lead: `(status, nextFollowUpAt)`, `(assignedToId, status)`, `createdAt`.
- Contact: `email`.
- Website: `host`, `(organizationId)`, `(leadId)`.
- Assessment: `(websiteId, createdAt desc)`, `(status)`, `(organizationId, createdAt desc)`.
- AssessmentFinding: `(assessmentId, category, severity)`.
- AuditLog: `(targetType, targetId)`, `(actorId, createdAt)`, `createdAt`.
- Translation tables: unique `(locale, slug)`.

# 6. Future: Agency CRM (Phase 4)

In the first release the CRM (Lead, Contact, Activity, Proposal) belongs to Keep Track only. When agencies use the platform for their own clients, they will need their own CRM. The planned approach is to add an optional `organizationId` to the CRM tables (null = Keep Track). This is a non-breaking migration. The final decision is made before Phase 4.

# 7. Data Retention (initial proposal)

| Data | Retention |
|---|---|
| Raw assessment output (object storage) | 90 days (`ARTIFACT_RETENTION_DAYS`); the assessment worker deletes older files daily |
| Assessments, findings, reports | Kept while the lead or customer relationship exists; 30 days when nobody requested the report (decision 0017) |
| Leads with status LOST and no activity | Anonymized after 24 months |
| Audit log | 3 years |
| Sessions | Until expiry, removed daily |

These periods must be confirmed against the privacy policy and the laws of each target country before launch.

# 8. Backups and Migrations

- Daily automated backups with point-in-time recovery (managed PostgreSQL).
- A restore is tested before launch and every quarter after.
- Migrations are reviewed in pull requests and run in CI before deployment.
- Destructive migrations (dropping columns or tables) are done in two releases: stop using the column, then remove it.
- The seed script (`apps/web/prisma/seed.ts`, `pnpm db:seed`, idempotent) creates the three concept projects for Our Work in both languages (M2). The first SUPER_ADMIN from environment variables is added in M3, and the four services in M5. It never creates fake customers, articles or results.
