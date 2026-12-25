# Keep Track

**Discover. Modernize. Optimize.**

Keep Track is a digital modernization company and the platform that runs it. The company assesses, modernizes and continuously improves business websites and e-commerce stores across the Middle East and North Africa. The platform handles the public website, automated website assessments, AI-assisted reports, lead management and projects. It is planned to become a SaaS product for agencies later.

Primary language: English. Second language: Arabic (full RTL).

> **Status:** Milestones M0 to M6 are complete. M7 (hardening and launch) is in progress: the platform runs locally, and is not deployed to production yet. See [docs/DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md) and the launch checklist in [docs/SECURITY.md](docs/SECURITY.md), section 14.

---

## Documentation

Start with the **[documentation index](docs/README.md)**. It explains what each document covers, the order to read them in, and which one wins when two disagree.

| Document | What it answers |
|---|---|
| [Project Foundation (PRD)](docs/PROJECT_FOUNDATION.md) | What we are building and why |
| [UX/UI & Product Specification](docs/product/UX_UI_PRODUCT_SPECIFICATION.md) | How the website works, sitemap and routes |
| [Homepage Design Specification](docs/product/HOMEPAGE_DESIGN_SPECIFICATION.md) | The homepage, section by section |
| [Architecture](docs/ARCHITECTURE.md) | How the system is built |
| [Database](docs/DATABASE.md) | Data model and ownership |
| [Security](docs/SECURITY.md) | Risks and required controls |
| [Development Roadmap](docs/DEVELOPMENT_ROADMAP.md) | Milestones and what "done" means |
| [Assessment Engine Evolution](docs/ASSESSMENT_ENGINE_EVOLUTION.md) | Measuring from MENA and scaling past API limits |
| [Decisions](docs/decisions/README.md) | Why important choices were made |
| [Glossary](docs/GLOSSARY.md) | Shared terms in English and Arabic |
| [Setup](docs/SETUP.md) | Running the project on your computer |
| [Operations](docs/OPERATIONS.md) | Production server, deploys, backups, monitoring |
| [CLAUDE.md](CLAUDE.md) | Rules for AI-assisted development |

## Repository Structure

```
keep-track/
├── apps/
│   ├── web/                   Next.js app: public website, admin, CRM, projects, AI reports
│   └── assessment-service/    Python (FastAPI) website assessment engine
├── packages/
│   ├── design-tokens/         Brand colors, typography, spacing
│   └── assessment-contract/   Types shared between the two apps
├── infra/                     Docker: local environment and production setup
├── docs/                      All documentation
├── CLAUDE.md
└── README.md
```


## Technology

Next.js · TypeScript · Tailwind CSS · PostgreSQL · Prisma · Redis · Python · FastAPI · Claude API · Docker

Details and reasons: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Getting Started (development)

See **[docs/SETUP.md](docs/SETUP.md)**. In short:

```bash
pnpm install && (cd apps/assessment-service && uv sync)
cp .env.example .env   # then fill in the secrets
docker compose -f infra/docker-compose.yml --env-file .env up --build
```

## Brand

The approved brand identity is in [docs/brand/](docs/brand/):

| Color | Hex | Use |
|---|---|---|
| Deep Navy | `#0B1F44` | Primary |
| Electric Blue | `#2563EB` | Accent, primary actions |
| Cyan | `#06B6D4` | Secondary highlights |
| Soft Gray | `#F1F5F9` | Background |
| Slate | `#64748B` | Secondary text |

Fonts: Inter (English), IBM Plex Sans Arabic (Arabic).
