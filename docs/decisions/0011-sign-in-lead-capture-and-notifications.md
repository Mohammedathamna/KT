# 0011. Sign-in, lead capture and notifications

- **Status:** Accepted
- **Date:** 2026-12-13
- **Decided by:** Engineering proposal (milestone M3). The founder chose items 1, 5 and 6 and approved the whole decision on 2026-12-13.

## Context

Milestone M3 adds the contact and consultation forms, the CRM tables, admin sign-in with two-factor authentication, the leads admin and an email to the team for new leads. ARCHITECTURE.md named Auth.js for sign-in. Auth.js v5 is still a beta (5.0.0-beta.32 in December 2026), and its email-and-password provider only works with JWT sessions, while SECURITY.md section 5 requires database sessions (so that changing a role can end a user's sessions). The email provider and the bot protection service were not chosen yet.

## Decision

1. **Better Auth 1.7 replaces Auth.js** for sign-in, behind the identity module (`apps/web/src/modules/identity`):
   - Email and password. Public sign-up is disabled: accounts are created by the seed (the first SUPER_ADMIN) and later by a SUPER_ADMIN.
   - Passwords are hashed with argon2id (`@node-rs/argon2`), minimum 12 characters. Outside local, passwords are also checked against known breached passwords (Have I Been Pwned, k-anonymity: only the first 5 characters of the SHA-1 hash leave the server).
   - Two-factor authentication with TOTP and backup codes (Better Auth `twoFactor` plugin). It is mandatory for platform roles: a platform user without it can only reach the two-factor setup page.
   - Database sessions in `Session`. They expire after 8 hours without activity (refreshed at most once an hour), and cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` outside local.
   - Sign-in attempts are rate-limited in Redis (5 per 15 minutes per IP and per account). After 5 wrong codes, two-factor is locked for 15 minutes.
   - Better Auth telemetry is off. A new secret `BETTER_AUTH_SECRET` signs cookies and encrypts TOTP secrets and backup codes (Better Auth stores backup codes in plain text unless told otherwise).
   - No `/api/auth` route is mounted: the pages call Better Auth from server actions, so there is no extra public endpoint to protect.
   - The tables `Session`, `Account`, `Verification` and `TwoFactor` follow Better Auth's shape. The password hash moves from `User` to the "credential" `Account`, and the TOTP secret moves to `TwoFactor`.
2. **The admin and sign-in pages live outside the language paths:** `/login` and `/admin`, as in ARCHITECTURE.md section 3. They have their own root layout and are never indexed. Their language follows the language last chosen on the website (the `NEXT_LOCALE` cookie) and can be switched in the admin.
3. **One public form on the Contact page** with a choice between "Request a consultation" (`CONSULTATION`) and "Send a message" (`CONTACT_FORM`). This adds no new route (decision 0008). It creates a Lead, its primary Contact and a SYSTEM Activity, and needs consent to the privacy notice. The form is a server action with Zod validation; the origin check is built into Next.js server actions.
4. **Lead fields from the form:** name, business email, optional phone, optional business name, business type, optional country (free text), and the message (stored as the lead's objective). `Lead.country` is nullable, because the contact form does not require a country (the assessment form in M4 will).
5. **Bot protection:** a hidden honeypot field and Redis rate limits (10 submissions per hour per IP) always apply. Cloudflare Turnstile is added when `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` are set, and it is required in production. The Content-Security-Policy allows Turnstile's frame (`frame-src https://challenges.cloudflare.com`).
6. **Email:** the notifications module sends through SMTP (`SMTP_URL`). Locally this is a Mailpit container that keeps every message in its own inbox at http://localhost:8025 and sends nothing out. The production provider (Resend or Postmark, both of which support SMTP) is chosen before launch (M7). Emails are sent by the worker from a BullMQ queue `notifications`, with retries, so a form never waits for the mail server. The new-lead email to `LEAD_NOTIFICATION_TO` contains the lead's source, business type and a link to the admin. It contains no visitor contact details.
7. **Audit log:** the audit module records sign-ins of platform users, new leads, and lead status, assignment and follow-up changes.
8. **Permissions:** `crm.read` and `crm.write` for STAFF; SUPER_ADMIN has every permission. The admin checks them on the server in every page and action.

## Alternatives Considered

- Auth.js v5 beta: a beta release, and JWT sessions with credentials, which contradicts SECURITY.md. Not chosen.
- Own sign-in code (argon2id, TOTP and sessions written in-house): full control, but more security-sensitive code to maintain. Not chosen.
- Choosing an email provider now: it needs an account and a verified domain, and SMTP keeps the choice open. Deferred to M7.
- A separate `/consultation` page: a new route outside decision 0008, for a form with the same fields. Not chosen.

## Consequences

- New environment variables: `BETTER_AUTH_SECRET`, `SMTP_URL`, `EMAIL_FROM`, `LEAD_NOTIFICATION_TO`, `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` (required in production), plus `SEED_SUPER_ADMIN_EMAIL`, `SEED_SUPER_ADMIN_NAME` and `SEED_SUPER_ADMIN_PASSWORD` for the seed only.
- The local Docker setup gains a Mailpit container.
- ARCHITECTURE.md, DATABASE.md 4.1 and 4.2, SECURITY.md sections 4, 5, 10 and 11, and SETUP.md are updated to match.
- Rate limits read the client address from the first `X-Forwarded-For` entry. In production the reverse proxy (M7) must overwrite that header, or the per-IP limits can be bypassed; the per-account limit and Better Auth's lockout still apply.
- The end-to-end tests cover the exit criteria of M3 (`apps/web/e2e/admin.spec.ts`): two test accounts are created in local and CI databases only.
- `dev:worker` now loads `apps/web/.env` (it never did; the worker had no job that needed it before M3).
- Customer sign-in by magic link (Phase 3) uses Better Auth's magic-link plugin on the same tables.

## References

DEVELOPMENT_ROADMAP.md (M3); SECURITY.md sections 4, 5, 6, 10 and 11; DATABASE.md 4.1, 4.2 and 4.7; ARCHITECTURE.md section 3; decisions 0004 and 0008.
