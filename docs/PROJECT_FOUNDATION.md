# Keep Track — Project Foundation & Product Requirements Document

**Document Version:** 1.0  
**Project Type:** Digital Modernization Company + SaaS Platform  
**Target Market:** Regional / MENA  
**Languages:** Arabic (RTL) + English (LTR)  
**Product Architecture:** Unified Platform  
**Status:** Approved (founder, 2026-12-25)

---

# 1. Executive Summary

Keep Track is a digital modernization company supported by an intelligent SaaS platform.

The company specializes in discovering, evaluating, modernizing, and continuously improving existing business websites and e-commerce platforms.

The platform combines four primary capabilities:

1. Public business website and service presentation.
2. Website intelligence and automated assessment.
3. Customer relationship and project management.
4. AI-assisted reporting and modernization recommendations.

The long-term vision is to transform Keep Track's internal technology into a standalone SaaS product that can serve independent developers, digital agencies, and website modernization companies.

## Core Positioning

We do not simply redesign websites.

We identify technical and business problems, develop measurable improvement strategies, and transform outdated digital experiences into modern, reliable, and scalable platforms.

## Proposed Tagline

Make Your Digital Presence Better.

---

# 2. Vision, Mission & Objectives

## Vision

Become a trusted digital modernization partner for businesses across the Middle East and North Africa.

## Mission

Help businesses improve their digital presence through modern engineering, performance optimization, user experience improvements, security-conscious development, and intelligent automation.

## Business Objectives

- Generate qualified leads through the official website.
- Build credibility through documented demonstration projects.
- Convert website assessments into paid modernization projects.
- Establish recurring revenue through maintenance subscriptions.
- Develop proprietary website analysis technology.
- Gradually commercialize the internal platform as a SaaS product.

## Product Objectives

- Provide automated website assessments.
- Generate understandable technical reports.
- Prioritize improvement opportunities.
- Manage leads and customer interactions.
- Manage projects and service requests.
- Support Arabic and English.
- Build a scalable foundation for future multi-tenant SaaS subscriptions.

---

# 3. Target Market

## Geographic Market

Initial focus:

- Saudi Arabia
- United Arab Emirates
- Jordan
- Palestine
- Qatar
- Kuwait
- Other MENA markets

Geographic expansion should follow actual demand and operational capabilities.

## Initial Business Segments

### Segment A: E-commerce Businesses

Common problems:

- Poor mobile shopping experience.
- Slow product pages.
- Complicated checkout processes.
- Weak product presentation.
- Outdated storefront technology.
- Poor technical SEO.

### Segment B: Service-Based Businesses

Examples:

- Consulting companies.
- Professional service providers.
- Marketing agencies.
- Engineering companies.
- Small and medium-sized businesses.

Common problems:

- Outdated corporate websites.
- Weak service presentation.
- Poor lead-generation experience.
- Difficult content management.
- Technical maintenance problems.

## Customer Personas

**Persona 1: Store Owner**

Owns an existing online store and wants better shopping experiences, reliability, and conversion opportunities.

**Persona 2: Business Owner**

Has an established business but an outdated website that does not represent the company's current quality.

**Persona 3: Digital Agency**

Needs a repeatable system to audit client websites and manage modernization opportunities.

---

# 4. Products & Services

## Service 1: Website Intelligence & Assessment

- Performance assessment.
- Mobile compatibility assessment.
- Technical SEO analysis.
- Accessibility assessment.
- Broken-link detection.
- Basic technology identification.
- Human-reviewed improvement recommendations.

## Service 2: Website Modernization

- Website redesign.
- Frontend redevelopment.
- Backend modernization.
- CMS modernization.
- Responsive design.
- Content architecture improvements.
- Migration planning.

## Service 3: Technical Excellence

- Performance optimization.
- Code quality improvements.
- Security review.
- Technical maintenance.
- Infrastructure improvements.
- Reliability improvements.

## Service 4: Continuous Optimization

- Maintenance subscriptions.
- Performance monitoring.
- Periodic assessments.
- Technical updates.
- Backup monitoring.
- Support and reporting.

All security testing beyond passive, publicly observable checks requires explicit authorization and a defined testing scope.

---

# 5. Product Architecture & Platform Modules

The platform is a unified application with separate functional modules.

## Module 1: Public Website

Routes (every public route is prefixed by the locale: `/en/...` or `/ar/...`):

- / (Home)
- /services
- /services/website-assessment
- /services/website-modernization
- /services/technical-excellence
- /services/continuous-optimization
- /solutions/ecommerce
- /solutions/service-businesses
- /work (Our Work: case studies and labeled concept projects)
- /work/[slug]
- /about
- /insights (blog)
- /insights/[slug]
- /contact
- /assessment (assessment request form, the primary conversion; contact details follow with the report request, decision 0017)
- /assessment/[id] (assessment status)
- /reports/[token] (shareable report link)
- /privacy, /terms, /cookies (legal pages)

Not in the first release: /pricing. Pricing is discussed in the FAQ and in proposals until fixed packages are defined.

The canonical sitemap is maintained in [product/UX_UI_PRODUCT_SPECIFICATION.md](product/UX_UI_PRODUCT_SPECIFICATION.md), section 4. Both documents must stay identical.

Requirements:

- SEO-friendly.
- Responsive.
- Arabic and English.
- RTL and LTR support.
- Fast page loading.
- Clear calls to action.
- Accessible navigation.
- Professional case studies.

## Module 2: Website Assessment Engine

Main workflow:

1. User submits a website URL.
2. System validates the URL.
3. System schedules an assessment.
4. Analysis workers collect permitted public information.
5. Results are normalized.
6. Scoring engine calculates category scores.
7. AI interprets the findings.
8. System generates a report.
9. User receives a report link or email notification.

Assessment categories:

- Performance.
- SEO.
- Accessibility.
- Mobile Experience.
- Technical Quality.

Security must be reported separately from general performance scores.

The system must never claim that a website is secure merely because no obvious issue was detected.

## Module 3: AI Reporting Engine

Responsibilities:

- Explain technical findings in accessible language.
- Group related problems.
- Prioritize recommendations.
- Generate Arabic and English summaries.
- Produce executive summaries.
- Draft project scopes.

AI outputs must be grounded in actual assessment findings.

The AI must not invent vulnerabilities, performance measurements, or business outcomes.

## Module 4: CRM & Lead Management

Features:

- Lead registration.
- Lead source tracking.
- Contact information.
- Business category.
- Website URL.
- Assessment status.
- Communication history.
- Lead qualification.
- Follow-up reminders.
- Lead-to-project conversion.

Lead statuses:

- New
- Assessment Pending
- Assessment Completed
- Contacted
- Qualified
- Proposal Sent
- Negotiation
- Won
- Lost

## Module 5: Project Management

Features:

- Project creation.
- Customer association.
- Project scope.
- Milestones.
- Task tracking.
- Project status.
- Deliverables.
- Internal notes.
- Completion reporting.

## Module 6: Customer Portal

Customers should eventually be able to:

- View assessment reports.
- Review proposals.
- Track project progress.
- Access deliverables.
- Submit support requests.
- View maintenance status.

## Module 7: Administration Dashboard

Administrative capabilities:

- Business overview.
- Leads overview.
- Assessment activity.
- Project statistics.
- Customer management.
- Report management.
- Service management.
- Case study management.
- Blog management.
- System configuration.

## Module 8: SaaS Subscription Management

Initially designed but not necessarily activated.

Future capabilities:

- Organization accounts.
- Multiple users per organization.
- Subscription plans.
- Usage limits.
- Assessment quotas.
- Billing history.
- API access.
- Agency workspaces.

---

# 6. Website Assessment Scoring

Initial scoring model:

| Category | Weight |
|---|---:|
| Performance | 25% |
| SEO | 20% |
| Accessibility | 20% |
| Mobile Experience | 20% |
| Technical Quality | 15% |
| Total | 100% |

Each category receives a score between 0 and 100.

The overall score is a weighted summary, not a certification or security guarantee.

The report must show:

- Score.
- Findings.
- Evidence.
- Severity.
- Business impact.
- Recommended action.
- Measurement date.

Assessment limitations must be visible to the user.

---

# 7. Functional Requirements

## Public Website

FR-001: The platform must provide Arabic and English interfaces.

FR-002: Users must be able to switch languages.

FR-003: The interface must support RTL and LTR layouts.

FR-004: Users must be able to submit website assessment requests.

FR-005: Users must be able to submit project inquiries.

FR-006: The website must display documented demonstration projects.

FR-007: The website must support search-engine optimization.

## Assessment Engine

FR-008: Users must be able to submit a valid HTTP or HTTPS website URL.

FR-009: The system must validate and normalize submitted URLs.

FR-010: The system must prevent access to internal and restricted network resources.

FR-011: Assessments must execute asynchronously.

FR-012: Users must be able to view assessment status.

FR-013: Results must be stored with timestamps.

FR-014: Users must be able to view historical assessments when authorized.

FR-015: Reports must be exportable.

## AI Engine

FR-016: AI must interpret structured assessment findings.

FR-017: AI must support Arabic and English.

FR-018: AI must distinguish verified findings from suggestions.

FR-019: AI must not fabricate technical evidence.

## CRM

FR-020: Administrators must be able to manage leads.

FR-021: Administrators must be able to change lead statuses.

FR-022: Administrators must be able to associate assessments with leads.

FR-023: Administrators must be able to create projects from qualified leads.

## Security & Access

FR-024: Administrative access must require authentication.

FR-025: Authorization must be enforced server-side.

FR-026: Customer data must be isolated by organization.

FR-027: Sensitive information must not be exposed in public API responses.

FR-028: Important administrative actions must be logged.

---

# 8. Non-Functional Requirements

## Performance

- Responsive user experience.
- Optimized images.
- Server-side rendering where appropriate.
- Efficient database queries.
- Background processing for long-running tasks.

## Security

- Secure authentication.
- Role-based authorization.
- Input validation.
- Output encoding.
- Rate limiting.
- CSRF protection where applicable.
- Secure session management.
- Protection against SSRF.
- Secrets stored outside source control.
- Audit logging.
- Dependency updates.
- Data retention policies.

## Reliability

- Background task retries.
- Error monitoring.
- Database backups.
- Graceful failure handling.
- Assessment timeouts.
- Idempotent job execution.

## Scalability

- Modular architecture.
- Background workers.
- Organization-based data ownership.
- Separation of assessment logic from presentation.
- Future API support.

## Accessibility

Target WCAG 2.2 AA where practical, with manual verification for critical workflows.

---

# 9. Proposed Technology Stack

## Frontend & Application

- Next.js
- TypeScript
- Tailwind CSS
- Accessible UI component system
- React Hook Form
- Zod

## Backend

- Next.js server-side application (public website, admin, portal, CRM, projects, AI reporting).
- Python FastAPI assessment service from the first release, deployed separately with its own worker.
- REST API contracts between the two, defined by the assessment service's OpenAPI schema.

See [ARCHITECTURE.md](ARCHITECTURE.md) for the full system design.

## Database

- PostgreSQL.
- Prisma ORM for the application database.

## Background Processing

- Redis.
- Python worker for assessment jobs (inside the assessment service).
- Node.js worker for application jobs (AI reports, email notifications).
- Retry and timeout policies.

## Assessment Tools

- Lighthouse.
- Google PageSpeed Insights API.
- HTML parsing.
- Technical SEO checks.
- Accessibility analysis.

## AI

- Anthropic Claude API (decision 0013).
- Structured outputs.
- Evidence-based prompts.
- Arabic and English report generation.

## Infrastructure

- Docker.
- GitHub.
- CI/CD.
- Sentry.
- Object storage.
- Managed PostgreSQL where practical.

---

# 10. Initial Database Entities

Core entities:

- User
- Organization
- OrganizationMember
- Role
- Lead
- Contact
- Website
- Assessment
- AssessmentResult
- AssessmentFinding
- AIReport
- Service
- Proposal
- Project
- ProjectTask
- ProjectMilestone
- Subscription
- UsageRecord
- Notification
- AuditLog

All customer-owned records must have explicit ownership relationships.

Organization isolation must be enforced in the application and database access layer.

---

# 11. User Roles

Keep Track is the name of the company and of the platform. It is the platform operator, not a customer organization. Keep Track's own team therefore uses platform-level roles that sit above all customer organizations.

## Super Admin

Full platform administration.

## Staff

Lead, assessment, and project management based on assigned permissions.

## Customer

Access to their own assessments, proposals, projects, and support requests.

## Agency Member

Future role for SaaS organizations managing multiple client websites.

---

# 12. MVP Scope

The first commercial release must include:

1. Professional bilingual website.
2. Services and case studies.
3. Assessment request form.
4. Automated assessment using a limited set of trusted tools.
5. Assessment result storage.
6. AI-generated report.
7. Admin dashboard.
8. Lead management.
9. Project management basics.
10. Email notifications.
11. Security and performance testing.
12. Production deployment.

Features such as advanced billing, agency white-labeling, public APIs, and complex multi-tenant SaaS subscriptions are outside the first release.

---

# 13. Success Metrics

Business KPIs:

- Qualified leads.
- Assessment-to-project conversion.
- Average project value.
- Customer acquisition cost.
- Monthly recurring revenue.
- Customer retention.

Product KPIs:

- Assessment completion rate.
- Assessment processing time.
- Report generation success rate.
- AI report correction rate.
- Platform availability.
- Error rate.

Initial targets must be established after collecting real usage data.

---

# 14. Development Principles

1. Security before convenience.
2. Evidence before AI interpretation.
3. Modular architecture.
4. Reusable components.
5. Strong TypeScript typing.
6. Explicit API contracts.
7. Automated testing.
8. Documentation alongside implementation.
9. No unnecessary dependencies.
10. No premature microservices.
11. No unsupported business claims.
12. No unauthorized security testing.

---

# 15. Product Evolution

Phase 1: Internal Business Platform.

Phase 2: Automated Website Intelligence.

Phase 3: Customer Portal.

Phase 4: Agency SaaS.

Phase 5: Public API and Integrations.

Phase 6: Advanced Benchmarking and Industry Intelligence.

---

# Final Product Definition

Keep Track is a bilingual digital modernization business powered by a unified SaaS platform.

It discovers opportunities, evaluates websites, explains technical problems, manages customer relationships, and delivers modernization services.

Its competitive advantage is the combination of engineering expertise, structured assessment data, intelligent reporting, and an integrated commercial workflow.