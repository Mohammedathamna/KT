# 0009. Bilingual shell and UI foundation choices

- **Status:** Proposed
- **Date:** 2026-12-10
- **Decided by:** Engineering (milestone M1), for founder approval

## Context

Milestone M1 builds the bilingual shell and the base components. Several implementation choices were not fixed by the existing documents: how fonts are delivered, how accessibility is tested, how errors are colored, and what stands in for the logo until production logo files exist.

## Decision

1. **Fonts are self-hosted** with `next/font/local` from the `@fontsource` packages (Inter variable, IBM Plex Sans Arabic 400–700, Arabic subset). Latin characters on Arabic pages use Inter.
2. **Accessibility is tested with Playwright and axe** (`@axe-core/playwright`) against the production build, in both languages, on a desktop and a mobile viewport. Serious and critical WCAG 2.2 A/AA violations fail CI.
3. **One functional color is added to the tokens:** Error `#B91C1C`, for validation and error messages only (contrast 6.5:1 on white). It is not a brand color.
4. **The header and footer use a text wordmark** ("Keep Track") until the production logo files exist (decision 0007). The `Logo` component is the only place to change.
5. **The language selector is a single link** to the same page in the other language (two languages only). A manual choice is stored in the `NEXT_LOCALE` cookie for one year (decision 0005).
6. **The component preview page** is `/[locale]/design-system`: not indexed, and a 404 when `APP_ENV=production`.

## Alternatives Considered

- `next/font/google`: downloads fonts from Google at build time; fails on slow or offline build machines and adds an external dependency to every build. Not chosen.
- Accessibility checks in Vitest with jsdom: cannot check color contrast or real layout. Not chosen.
- A language dropdown menu: more code and more keyboard states for only two options. Not chosen.

## Consequences

- Builds (local, CI, Docker) need no network access for fonts, and visitors' browsers make no font requests to third parties.
- CI installs Playwright's Chromium (about one minute). Locally, `PLAYWRIGHT_CHANNEL=msedge` or `chrome` uses an installed browser instead.
- The Arabic tagline ("اكتشف. حدّث. حسّن.") and the Arabic service names are proposals and need founder approval (GLOSSARY.md).

## References

DEVELOPMENT_ROADMAP.md (M1); ARCHITECTURE.md sections 9, 10 and 13; decisions 0005 and 0007
