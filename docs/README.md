# Keep Track — Documentation Index

This folder holds all Keep Track documentation. Read this page first.

---

# 1. Folder Structure

```
docs/
├── README.md                          this index
├── PROJECT_FOUNDATION.md              product requirements (PRD)
├── ARCHITECTURE.md                    system design
├── DATABASE.md                        data model
├── SECURITY.md                        security design
├── DEVELOPMENT_ROADMAP.md             milestones
├── ASSESSMENT_ENGINE_EVOLUTION.md     regional measurement and scaling plan
├── GLOSSARY.md                        shared terms (English / Arabic)
├── SETUP.md                           running the project locally
├── OPERATIONS.md                      production server, deploys, backups, monitoring
├── product/
│   ├── UX_UI_PRODUCT_SPECIFICATION.md     website UX, sitemap, routes
│   └── HOMEPAGE_DESIGN_SPECIFICATION.md   homepage, section by section
├── brand/
│   ├── brand-identity-board.png       approved brand identity
│   ├── kt-monogram.svg                KT monogram, gradient (also -white and -navy versions)
│   └── kt-logo-concept-mint.png       earlier logo concept (not approved)
└── decisions/
    ├── README.md                      decision log and template
    └── 0001-....md                    one file per decision
```

Added during development (not yet created):
- `API.md`: generated from the assessment service's OpenAPI schema.
- `CHANGELOG.md` (repository root): changes in each release.

# 2. Reading Order

| Who | Read |
|---|---|
| Anyone new to the project | Root README → PROJECT_FOUNDATION → GLOSSARY |
| Designer | PROJECT_FOUNDATION → product/ → brand/ |
| Developer | SETUP → PROJECT_FOUNDATION → ARCHITECTURE → DATABASE → SECURITY → DEVELOPMENT_ROADMAP → ASSESSMENT_ENGINE_EVOLUTION → decisions/ → CLAUDE.md |
| Reviewer of a technical change | The decision records related to that area |

# 3. Which Document Wins

When two documents disagree, the more specific one wins for its own topic. The disagreement is a bug: fix it in the same change.

| Topic | Source of truth |
|---|---|
| Business goals, services, scope, roles | PROJECT_FOUNDATION.md |
| Sitemap and public routes | product/UX_UI_PRODUCT_SPECIFICATION.md, section 4 |
| Homepage layout and copy | product/HOMEPAGE_DESIGN_SPECIFICATION.md |
| Colors, fonts, logo | brand/brand-identity-board.png and decision 0007 |
| System design, modules, services | ARCHITECTURE.md |
| Tables, fields, ownership | DATABASE.md (Prisma schema once code exists) |
| Security controls | SECURITY.md |
| Order of work | DEVELOPMENT_ROADMAP.md |
| Future of performance measurement (regions, quota) | ASSESSMENT_ENGINE_EVOLUTION.md |
| Why something was decided | decisions/ |
| Meaning of a term | GLOSSARY.md |
| Rules for AI-assisted coding | CLAUDE.md (repository root) |

A decision record marked **Accepted** overrides older text in any document until that document is updated.

# 4. Keeping Documentation Current

- Documentation changes go in the same pull request as the code they describe.
- A significant decision (architecture, data ownership, security, language, brand, scope) gets a decision record before or with the change.
- Every document keeps its version and status at the top. Status values: **Draft**, **Approved**, **Superseded**.
- File names: uppercase with underscores for documents (`DATABASE.md`), lowercase with hyphens for images and decision records. No spaces or special characters.
- Documents are written in English. User-facing content (website copy, reports) is prepared in English and Arabic.

# 5. Document Status

| Document | Version | Status |
|---|---|---|
| PROJECT_FOUNDATION.md | 1.0 | Approved (founder, 2026-12-25) |
| product/UX_UI_PRODUCT_SPECIFICATION.md | 1.0 | Approved (founder, 2026-12-25) |
| product/HOMEPAGE_DESIGN_SPECIFICATION.md | 1.0 | Approved (founder, 2026-12-25) |
| ARCHITECTURE.md | 1.0 | Approved (founder, 2026-12-25) |
| DATABASE.md | 1.0 | Approved (founder, 2026-12-25) |
| SECURITY.md | 1.0 | Approved (founder, 2026-12-25) |
| DEVELOPMENT_ROADMAP.md | 1.0 | Approved (founder, 2026-12-25) |
| ASSESSMENT_ENGINE_EVOLUTION.md | 1.0 | Approved (founder, 2026-12-25) |
| GLOSSARY.md | 1.0 | Draft |
| SETUP.md | 1.0 | Current |
| OPERATIONS.md | 1.0 | Current (decision 0016) |
