# Keep Track — Security Design

**Document Version:** 1.0
**Status:** Approved (founder, 2026-12-25)
**Related:** ARCHITECTURE.md, DATABASE.md

---

# 1. Scope and Principles

Keep Track accepts website addresses from anyone on the internet and fetches them from its own servers. That makes the assessment engine the most exposed part of the platform. This document defines the minimum controls for the first release.

Principles:
1. Security before convenience.
2. Every external input is untrusted: URLs, form fields, website content, callbacks.
3. Authorization is enforced on the server, in one place per module.
4. The platform performs only passive, publicly observable checks unless a customer has given written authorization with a defined scope.
5. The platform never states that a website is "secure".

# 2. Main Risks

| # | Risk | Main controls |
|---|---|---|
| R1 | SSRF: a submitted URL makes our server reach internal services or cloud metadata | Section 3 |
| R2 | The assessment engine is abused to attack or flood third-party sites | Rate limits, crawl limits, passive checks only (section 4) |
| R3 | One customer sees another customer's data | Organization isolation (section 6) |
| R4 | Takeover of a Keep Track team account | Two-factor authentication, session controls (section 5) |
| R5 | Prompt injection: text on a scanned website manipulates the AI report | The AI receives only structured findings (section 7) |
| R6 | Forged results sent to the web app | Signed callbacks (section 8) |
| R7 | Spam and bots on public forms | Rate limits, bot protection (section 4) |
| R8 | Leaked secrets | Secret management (section 9) |
| R9 | Report links shared or guessed | Random tokens, expiry, revocation (section 6) |

# 3. SSRF Protection (assessment service)

All outgoing requests from the assessment service go through one module: `app/security/safe_http.py`. No other code may create its own HTTP client. A test checks this (`tests/test_http_boundary.py`). The only exceptions are the result callback and raw output storage, which call fixed internal addresses from the settings, never a user's URL (decision 0012).

## 3.1 URL validation
- Only `http` and `https`.
- Ports 80 and 443 only.
- No usernames or passwords in the URL.
- Hostname is converted to IDNA (punycode), lowercase; maximum URL length 2,048.
- Hostnames that are raw IP addresses are rejected in the public form.
- Hostnames such as `localhost`, `*.local`, `*.internal`, and the hosting provider's internal domains are rejected.

## 3.2 Address checks (at connection time)
- The hostname is resolved by the service, and **every** returned address is checked.
- "No such name" and "DNS gave no answer" are different results. A lookup without an answer is tried up to 3 times within 8 s. If it still fails, no request is sent, and the website is not reported as missing.
- Blocked ranges include: private (10/8, 172.16/12, 192.168/16), loopback (127/8, ::1), link-local (169.254/16, fe80::/10, including cloud metadata 169.254.169.254), carrier-grade NAT (100.64/10), unique local IPv6 (fc00::/7), multicast, reserved, unspecified, and every IPv6 form that carries an IPv4 address (mapped, compatible, 6to4, Teredo, NAT64) is checked as that IPv4 address.
- The connection is made to the **checked IP address** (with the original hostname for TLS and the Host header), so the DNS answer cannot change between the check and the connection (DNS rebinding).
- IPv4 addresses are tried first. If an address cannot be connected to (connect timeout or no route), the next checked address is tried, within the same request time limit. A TLS error stops at once. The production scanner has no IPv6 route (decision 0016), and many networks have none, so a site whose DNS lists IPv6 first must still be reachable over IPv4.

## 3.3 Redirects
- Followed manually, maximum 5.
- Every redirect target goes through 3.1 and 3.2 again.

## 3.4 Limits
- Connect timeout 5 s, total timeout per request 15 s, whole assessment 120 s.
- Maximum response size 5 MB; reading stops after that.
- Only text/html and a few expected content types are parsed.
- Maximum 50 URLs per assessment, same site only.
- At most 2 requests per second to the same host, counted in Redis for all assessments and workers together (decision 0018). A request waits at most 30 s for its turn. Without Redis, each worker process keeps the limit by itself.
- User agent identifies Keep Track and links to a page explaining the scanner.

## 3.5 Network layer (second line of defense)
- The assessment worker runs in its own network with no route to the database, the web app's internal network or the cloud metadata service.
- Its outbound traffic passes an egress filter that blocks the ranges in 3.2 and the server itself, even if application code has a bug.
- The filter is active before the scanner starts, after a reboot and in every deploy. It also cuts connections that were already open. Every deploy checks it from inside the scanner (decision 0018).
- The container runs as a non-root user with a read-only file system.

## 3.6 Tests
A dedicated test suite covers: private IPs, IPv6 forms, decimal and octal IP notation, DNS names that resolve to private addresses, redirects to internal addresses, rebinding attempts, fallback to the next address, oversized responses and slow responses. These tests run in CI and must pass for every change.

## 3.7 Results back to the web app
- The callback route (`/api/internal/assessments/[id]/result`) accepts a request only with a valid HMAC signature over the timestamp and the exact body, at most 5 minutes old; the body is read up to 1 MB (with or without Content-Length), then validated with Zod. It must also be reachable only from the private network (hosting setup, M7).
- The visitor's status page is reached through a random token (18 bytes); only its SHA-256 hash is stored. The page is not indexed, sends no referrer, and shows no contact details or findings.
- The web app checks a typed address with the same rules as 3.1 before saving it, and asks the service's `/v1/url-check` (DNS and address checks, no request to the website). When the service is unavailable or DNS gives no answer (503), the request is accepted. The worker checks everything again before any request.

# 4. Abuse Prevention

| Control | Initial limit |
|---|---|
| Public assessment requests per IP | 5 per hour, 20 per day |
| Report requests per email | 3 per day (the assessment form asks for no email, decision 0017) |
| Report requests per IP | 10 per hour |
| Assessments of the same page address (public) | 1 complete result per 24 hours, then reused (decision 0012). Other paths of the website are measured; the per-IP limits and the 2 requests per second (3.4) still apply |
| Contact and consultation forms per IP | 10 per hour |
| Sign-in attempts | 5 per 15 minutes per account and per IP, then a delay |
| Global assessment concurrency | Fixed number of workers. The queue itself has no length limit yet; the limits above bound how fast it grows |

- Bot protection on public forms (since M3, decision 0011): a hidden honeypot field and the per-IP limit always; Cloudflare Turnstile when its keys are set (required in production), verified on the server and failing closed.
- A list of hosts whose owners asked not to be assessed (since M7, admin page "Websites not to assess", permission `assessments.write`).
  - It is checked when a request arrives, and again right before each job is sent to the assessment service. A job already waiting then fails with `OPTED_OUT`.
  - An entry covers the host and its subdomains; `www.` is ignored.
  - The scanner page (`/scanner`) tells owners how to ask.
- Rate limits are stored in Redis and apply to the web app and the assessment service.
  - The per-account key is a hash of the email, so Redis never holds addresses.
  - The client address is the first `X-Forwarded-For` entry, which the reverse proxy in front of the app must set (M7).
- When Redis is down or does not answer within 1 second, each web process counts for itself (decision 0018):
  - the limit per visitor stays the same for every operation;
  - anonymous operations also get a total for all visitors: 30 assessments per hour and 200 per day, 100 contact forms per hour, 100 report requests per hour;
  - sign-in has no total, so a flood cannot lock the team out. Better Auth's account lockout (5 failed attempts, 15 minutes) protects it as well.
  - The outage is logged and reaches Sentry, without the visitor's address.

## 4.1 What the assessment does and does not do

Does: loads public pages, reads public HTML and headers, uses the PageSpeed Insights API, checks a limited number of same-site links, reads TLS and security headers of the homepage.

Does not: sign in, submit forms, guess paths, scan ports, test for vulnerabilities, send attack payloads, or bypass robots or access controls.

Anything beyond this list requires written authorization from the website owner, a defined scope and a time window, recorded in the system before work starts.

# 5. Authentication and Sessions

- Library: Better Auth (decision 0011), called from server actions only.
- Passwords: argon2id; minimum 12 characters; checked against known breached passwords outside local development.
- Two-factor authentication (TOTP) is mandatory for SUPER_ADMIN and STAFF: until it is set up, a team member can only reach the setup page. Ten single-use backup codes are shown once; the secret and the codes are stored encrypted.
- Customers sign in by magic link (single use, expires in 15 minutes).
- Sessions: database sessions, `HttpOnly`, `Secure`, `SameSite=Lax` cookies. Admin sessions expire after 8 hours of inactivity.
- Role or permission changes end the user's other sessions.
- Account recovery for platform roles needs a SUPER_ADMIN.

# 6. Authorization and Data Isolation

- Every server action and route handler calls the module's policy before reading or writing data.
- Platform roles: access by permission (see DATABASE.md, StaffPermission).
- Organization roles: access only to their own organization's data. Every repository query includes `organizationId` from the access context, not from user input.
- Row-level security in PostgreSQL is added before the customer portal goes live.
- Tests check that a user of organization A receives "not found" (not "forbidden") for every resource of organization B.
- Report links: 32 random bytes, only the hash is stored, valid for 30 days, can be revoked, not indexed by search engines (`noindex`), no personal data in the URL.
- Assessment status pages (`/assessment/[token]`) show the status and the scores, not the findings or the report, and use an unguessable token. Whoever has the link can request the report, once.

# 7. AI Safety

- The model receives only structured findings and scores, never the raw HTML or text of the scanned website.
- Strings from websites that appear in evidence (for example a page title) are length-limited and passed as data fields, not as instructions.
- Output must match a JSON schema and reference existing finding IDs; otherwise it is rejected and retried, then marked FAILED.
- The report never contains statements such as "your website is secure". A check on the output blocks these phrases in both languages.
- No customer personal data (names, emails) is sent to the AI provider.
- The provider's data retention settings must be configured to the lowest available level.
- Provider: Anthropic Claude (decision 0013). `ANTHROPIC_API_KEY` exists only in the web app's server environment (used by the worker); the visitor's objective and contact details are never sent. Every report is reviewed by the team before the visitor receives it.

# 8. Service-to-Service Security

- Web app → assessment service: bearer token, private network only.
- Assessment service → web app callback: HMAC-SHA256 signature over timestamp + body, maximum age 5 minutes, idempotency key per attempt. The internal endpoint is not reachable from the internet.
- Different secrets for each direction and each environment; rotated at least every 6 months and immediately after any suspected leak.

# 9. Secrets and Configuration

- Secrets are stored in the hosting provider's secret manager, never in the repository. First release (decision 0016): one root-only file on the server (`/etc/keep-track/production.env`, mode 600), because a single VPS has no secret manager.
- `.env` files are in `.gitignore`; `.env.example` contains names only.
- Environment variables are validated at startup (Zod in web, Pydantic Settings in the service). The app does not start with missing or invalid configuration.
- Only variables prefixed `NEXT_PUBLIC_` reach the browser, and none of them is secret. CI checks this.
- Secret scanning (GitHub secret scanning or gitleaks) runs on every push.

# 10. Web Application Security

- Input validation with Zod on every server entry point; output escaped by React (no `dangerouslySetInnerHTML` except for sanitized content from the CMS, JSON-LD, and the two-factor QR code, an SVG the server draws from its own TOTP address).
- CSRF: Next.js server actions with origin checks; `SameSite` cookies.
- Security headers: Content-Security-Policy (with nonces), Strict-Transport-Security, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, frame-ancestors 'none'.
- Content-Security-Policy (since M2, decision 0010): a fresh nonce per request in `apps/web/src/proxy.ts`; `script-src 'self' 'nonce-…' 'strict-dynamic'` (no `'unsafe-inline'`, no `'unsafe-eval'` in production), `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`, `upgrade-insecure-requests` outside local, and `frame-src https://challenges.cloudflare.com` for Turnstile (M3). Styles allow `'unsafe-inline'` because UI libraries set inline styles. JSON-LD is the only `dangerouslySetInnerHTML`: its JSON escapes `<`, so it cannot close the script element.
- File uploads (deliverables, images): type and size checks, stored in object storage with private access and signed URLs, never served from the app domain as HTML.
- Dependencies: Dependabot (npm and pip), lockfiles committed, CI fails on known critical vulnerabilities.

# 11. Logging and Monitoring

- Audit log (DATABASE.md 4.7) records at least (M3 records sign-ins, two-factor setup, lead creation, status, assignment and follow-up changes): sign-ins of platform users, role and permission changes, lead status changes, report approval and sending, proposal status changes, lead conversion with every website, assessment and proposal moved to the organization (`ownership.changed`), project changes (M6, decision 0015), data exports, deletion of records, changes to case studies and services, and access granted to customer organizations.
- Application logs are structured JSON with a request ID across both services. Passwords, tokens, secrets, full report contents and personal data are never logged.
- Sentry in both apps, with personal data scrubbing enabled. Logged errors reach it with the fixed log message, the error's class and code, and the place in the code, never with the error's own text (decision 0018).
- Alerts: repeated SSRF blocks from one source, failed sign-in bursts, callback signature failures, queue backlog, error rate increases.

# 12. Privacy

- The assessment form asks for no personal data. Contact details and consent are asked for with the report request, with a link to the privacy policy; consent time is stored. An assessment whose report nobody requested is deleted after 30 days (decision 0017).
- Personal data is limited to what is needed for follow-up.
- Requests to access or delete personal data are handled by a SUPER_ADMIN and recorded in the audit log.
- Analytics are privacy-friendly; non-essential cookies need consent.
- Legal review is required for each target country before launch (for example Saudi PDPL and UAE PDPL).

# 13. Incident Response (minimum)

1. Contain: revoke sessions and tokens, rotate secrets, stop the assessment workers if needed.
2. Assess: use the audit log and application logs to find what was affected.
3. Notify: affected customers and authorities where the law requires it.
4. Review: write a short report and add the missing control or test.

# 14. Before Launch Checklist

Status on 2026-12-14 (M7). How to check each item on the server: OPERATIONS.md section 9.

- [x] SSRF test suite passes in CI (`test_url_guard.py`, `test_http_boundary.py`, `test_safe_http.py`).
- [ ] Egress filter verified from the deployed assessment worker (internal addresses unreachable).
  - The firewall, deploy and check scripts are tested in CI with a real Docker inside a container, including a reboot (`infra/production/tests/egress-test.sh`).
  - Still to run on the server: a deploy (it runs `check-egress.sh`) and a reboot followed by `check-egress.sh`.
- [x] Two-factor authentication enforced for all platform users (since M3).
- [ ] Organization isolation tests pass.
  - No organization user can sign in before the customer portal (Phase 3), so there is nothing to isolate yet.
  - Required before the portal opens.
- [ ] Security headers verified on production. They are set by the app (next.config.ts, proxy.ts) and pass locally; to check with `curl` on the domain.
- [ ] Rate limits and bot protection active on all public forms.
  - Rate limits and the honeypot are active.
  - Turnstile needs its production keys.
- [x] Host opt-out list (section 4) checked before every assessment (M7).
- [ ] Secrets only in the server's root-only settings file (decision 0016); secret scanning active in CI (gitleaks, active).
- [ ] Backups restored successfully once.
  - Backup and restore were tested locally: row counts matched, the restore took 5 seconds.
  - Still to do on production.
- [ ] Privacy policy, terms and scanner information page published.
  - The pages exist in both languages, marked as drafts.
  - They need a legal review, and the privacy policy must name the service providers (decision 0016).
- [ ] External security review of the assessment service (recommended).
