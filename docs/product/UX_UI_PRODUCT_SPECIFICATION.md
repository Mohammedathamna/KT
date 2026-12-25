# Keep Track
## Official Website — UX/UI & Product Specification
**Version:** 1.0  
**Status:** Approved (founder, 2026-12-25)  
**Brand:** Keep Track  
**Tagline:** Discover. Modernize. Optimize.

---

# 1. Product Purpose

The Keep Track website is the primary marketing, credibility, and customer acquisition channel for the company.

It must:
- Explain Keep Track's specialization.
- Demonstrate its capabilities.
- Present its services and solutions.
- Showcase credible project work.
- Convert visitors into qualified leads.
- Introduce the proprietary assessment platform.
- Support Arabic and English experiences.

The website must not look or behave like a generic web design agency template.

# 2. Target Audience

## Primary Audience A — E-commerce Businesses
Decision-makers:
- Store owners.
- E-commerce managers.
- Founders.
- Digital operations managers.

Main concerns:
- Website performance.
- Mobile shopping experience.
- Product discovery.
- Checkout usability.
- Technical limitations.

## Primary Audience B — Service Businesses
Decision-makers:
- Business owners.
- Founders.
- Marketing managers.
- Operations managers.

Main concerns:
- Website credibility.
- Service presentation.
- Lead generation.
- Mobile usability.
- Technical maintenance.

# 3. Brand Application

Use the approved Keep Track brand direction:

- Connected KT monogram.
- Deep Navy: #0B1F44 (Primary).
- Electric Blue: #2563EB (Accent).
- Cyan: #06B6D4 (Secondary).
- Soft Gray: #F1F5F9 (Background).
- Slate: #64748B (Secondary Text).
- Inter for English.
- IBM Plex Sans Arabic for Arabic.
- Tagline: Discover. Modernize. Optimize.

# 4. Sitemap

This is the canonical sitemap. [PROJECT_FOUNDATION.md](../PROJECT_FOUNDATION.md) (Module 1) lists the same routes.

Every public route is prefixed by the locale: `/en/...` or `/ar/...`.

## Public Website
| Page | Route |
|---|---|
| Home | / |
| Services (overview) | /services |
| Solutions (overview) | /solutions |
| Our Work | /work |
| Project detail | /work/[slug] |
| About | /about |
| Insights | /insights |
| Article | /insights/[slug] |
| Contact | /contact |
| Website Assessment request | /assessment |
| Assessment status | /assessment/[id] |
| Shared report | /reports/[token] |

## Service Pages
The four services are the same everywhere (homepage, service pages, PRD):

| Service | Route |
|---|---|
| Website Intelligence & Assessment | /services/website-assessment |
| Website Modernization | /services/website-modernization |
| Technical Excellence | /services/technical-excellence |
| Continuous Optimization | /services/continuous-optimization |

E-commerce modernization is presented as an industry solution (below), not as a separate service.

## Solutions Pages
| Solution | Route |
|---|---|
| E-commerce | /solutions/ecommerce |
| Service Businesses | /solutions/service-businesses |

## Legal Pages
| Page | Route |
|---|---|
| Privacy Policy | /privacy |
| Terms of Service | /terms |
| Cookie Policy, where applicable | /cookies |

## Not in the First Release
- Pricing page (/pricing). Pricing is covered in the FAQ and in proposals until fixed packages exist.

## Application (behind sign-in)
| Area | Route | Phase |
|---|---|---|
| Sign in | /login | MVP |
| Admin dashboard (Keep Track team) | /admin | MVP |
| Customer portal: assessments, reports, projects | /portal | Phase 3 |
| Subscription management | /portal/billing | Phase 4 |

# 5. Homepage Structure

The detailed section-by-section design is in [HOMEPAGE_DESIGN_SPECIFICATION.md](HOMEPAGE_DESIGN_SPECIFICATION.md), which takes precedence for layout and copy.

## Section 1 — Hero

Headline:
"Your website deserves more than a redesign."

Supporting copy:
"We identify what's holding your digital presence back, modernize the experience, and help your business move forward."

Primary CTA:
"Analyze Your Website"

Secondary CTA:
"Explore Our Services"

Visual direction:
A refined technical visual showing website interfaces, performance indicators, and the Connected KT brand motif.

Avoid generic stock photography and excessive decorative animations.

## Section 2 — The Problem

Explain common problems:
- Slow websites.
- Poor mobile experiences.
- Outdated design.
- Confusing user journeys.
- Technical limitations.
- Weak conversion paths.

## Section 3 — Our Approach

Three stages:

Discover:
Assess the website and identify improvement opportunities.

Modernize:
Improve the experience, design, architecture, and technical quality.

Optimize:
Maintain and improve the website continuously.

## Section 4 — Services

Present:
- Website Intelligence & Assessment.
- Website Modernization.
- Technical Excellence.
- Continuous Optimization.

Each service card must link to a detailed service page.

## Section 5 — Solutions by Industry

Present two initial verticals:
- E-commerce.
- Service-Based Businesses.

Explain the specific problems and deliverables relevant to each.

## Section 6 — Selected Work

Showcase:
- E-commerce demo.
- Service-business demo.
- Additional experimental project when available.

Clearly distinguish:
- Real client projects.
- Concept projects.
- Internal demonstrations.

Never fabricate client names, testimonials, business outcomes, or performance improvements.

## Section 7 — How We Work

1. Initial Discovery.
2. Website Assessment.
3. Proposal and Scope.
4. Modernization.
5. Quality Assurance.
6. Launch and Continuous Optimization.

## Section 8 — Why Keep Track

Differentiators:
- Assessment before implementation.
- Evidence-based recommendations.
- Modern engineering.
- Design and technical quality together.
- Continuous improvement.
- Proprietary technology platform.

## Section 9 — FAQ

Address:
- What does website modernization mean?
- How is Keep Track different from a web design agency?
- How long does a project take?
- How much does modernization cost?
- Can Keep Track work with an existing website?
- Does Keep Track offer maintenance?
- What does the website assessment include?

## Section 10 — Final CTA

Headline:
"Ready to move your website forward?"

CTA:
"Start Your Website Assessment"

Secondary CTA:
"Talk to Keep Track"

# 6. Conversion Architecture

Primary conversion:
Website Assessment Request.

Secondary conversion:
Consultation Request.

Supporting conversion:
Contact Form.

Expected flow:

Visitor → Website URL Submission → Assessment → Results → Contact Capture → CRM → Human Follow-up → Proposal.

Important:
The website must distinguish between:
- Public, automated assessment.
- Professional, human-reviewed assessment.
- Paid detailed assessment.

Do not promise a free complete professional audit unless the business explicitly offers one.

# 7. Assessment Intake UX

The website comes first; contact details are asked for only when the visitor requests the full report (decision 0017).

Initial fields:
- Website URL.
- Business type.
- Country.
- Preferred language.

After the results, to request the full report:
- Name.
- Business email.
- Optional project objective.
- Consent.

Keep the initial submission short.

Before scanning:
- Validate and normalize the URL.
- Accept only HTTP/HTTPS.
- Apply SSRF protections.
- Apply request limits.
- Isolate assessment workers.
- Avoid intrusive security testing.

Show users what the assessment checks and what it does not check.

# 8. Navigation

Desktop:
- Logo.
- Services.
- Solutions.
- Our Work.
- About.
- Insights.
- Language Selector.
- Get Started CTA (links to /assessment).

Mobile:
- Compact logo.
- Accessible navigation menu.
- Language selector.
- Prominent assessment CTA.

The header should remain simple and consistent.

# 9. UX Requirements

- Clear visual hierarchy.
- Strong CTA placement.
- Mobile-first responsiveness.
- Accessible navigation.
- Consistent spacing.
- Fast page rendering.
- Minimal unnecessary animation.
- Clear loading and error states.
- Form validation with understandable messages.
- No dark patterns.

# 10. Bilingual Experience

Languages:
- English.
- Arabic.

Requirements:
- Complete content localization.
- Correct RTL and LTR behavior.
- Locale-aware navigation.
- Localized metadata.
- Proper language attributes.
- Consistent typography.
- No mixed-direction layout errors.
- SEO-friendly language routes, such as /en and /ar.

# 11. Visual Design Direction

Modern Engineering Aesthetic.

Use:
- Navy and blue visual hierarchy.
- Cyan accents.
- Structured grid layouts.
- Refined geometric patterns.
- Product screenshots and real interface previews.
- Data visualization when relevant.
- Subtle, purposeful motion.

Avoid:
- Generic agency templates.
- Excessive gradients.
- Overloaded animations.
- Unnecessary 3D visuals.
- Unsupported statistics.

# 12. Technical Direction

Preferred stack:
- Next.js.
- TypeScript.
- Tailwind CSS.
- Reusable component system.
- PostgreSQL and Prisma for application data.
- Python (FastAPI) assessment service from the first release.
- Server-side validation.
- Secure API boundaries.

Technical requirements:
- SEO metadata.
- Sitemap and robots configuration.
- Structured data where appropriate.
- Image optimization.
- Accessibility testing.
- Performance budgets.
- Error monitoring.
- Analytics with appropriate privacy controls.

# 13. MVP Scope

Must Have:
- Homepage.
- Services pages.
- Solutions pages.
- About.
- Contact.
- Concept portfolio.
- Arabic and English.
- Responsive UI.
- Website assessment intake.
- CRM lead integration.
- Privacy and legal pages.

Should Have:
- Assessment results preview.
- Blog/Insights CMS.
- Consultation scheduling.
- Client inquiry tracking.

Later:
- Self-service customer dashboard.
- Subscription billing.
- White-label reports.
- Agency accounts.
- Public assessment API.

# 14. Success Metrics

Track:
- Qualified leads.
- Assessment submissions.
- Contact form completion.
- Visitor-to-lead conversion.
- Lead-to-meeting conversion.
- Lead-to-customer conversion.
- Service page engagement.
- Website performance.
- Accessibility quality.

Do not optimize only for page views.

# 15. Content and Trust Requirements

- Use accurate service descriptions.
- Show real capabilities.
- Label concept projects clearly.
- Obtain permission before publishing client work.
- Do not invent testimonials.
- Do not claim guaranteed rankings or revenue increases.
- Explain assessment limitations.
- Make privacy practices clear.

# 16. Design Deliverables

Before implementation:
1. Sitemap.
2. Homepage wireframe.
3. Desktop UI design.
4. Mobile UI design.
5. Service page template.
6. Case study template.
7. Assessment intake flow.
8. Arabic RTL review.
9. Component and design tokens.
10. Responsive behavior specification.

# 17. Implementation Principle

Design and validate the public website experience before expanding the SaaS dashboard.

Build incrementally:
- Foundation and design system.
- Public pages.
- Lead capture.
- Assessment integration.
- CMS and portfolio.
- Customer portal later.

**Document Status:** Approved (founder, 2026-12-25).