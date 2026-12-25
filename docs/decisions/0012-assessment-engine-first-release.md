# 0012. Assessment engine: first release

- **Status:** Accepted
- **Date:** 2026-12-13
- **Decided by:** Engineering proposal (milestone M4). The founder chose items 3, 7, 8 and 9 on 2026-12-13, and SeaweedFS for local storage (item 7) the same day; the founder approved the whole decision on 2026-12-14.

## Context

Milestone M4 builds the automated website assessment described in ARCHITECTURE.md section 5, SECURITY.md section 3 and ASSESSMENT_ENGINE_EVOLUTION.md (Level 0 and section 3). Those documents fix the pipeline, the SSRF rules, the categories and their weights. This decision records the choices they leave open.

## Decision

1. **One safe HTTP client.** Every outgoing request of the assessment service goes through `app/security/safe_http.py`, built on `httpx2` (already used by the tests):
   - The URL guard (`app/security/url_guard.py`) normalizes and checks the URL (SECURITY.md 3.1).
   - The client resolves the host itself, checks **every** address (3.2), then connects to the checked address, keeping the original hostname for TLS (`sni_hostname`) and the `Host` header. DNS cannot change between the check and the connection.
   - Redirects are followed by the client, at most 5, each one checked again. Size, time and content-type limits from 3.4.
   - A test fails if any other module imports an HTTP library. The only exceptions are the result callback (`app/delivery/callback.py`) and raw output storage (`app/storage/objects.py`), which call fixed internal addresses from the settings, never a user's URL.
   - The PageSpeed Insights API is called through the same client (Google's address passes the checks like any other).
2. **HTML parsing with selectolax** (fast, no network access, no JavaScript), with its Lexbor parser (`selectolax.lexbor`).
3. **PageSpeed Insights with an API key** (`PAGESPEED_API_KEY`), created by the founder in Google Cloud and kept only in the service's environment. Without a key, local runs use Google's small keyless quota.
4. **Findings catalog in code** (`app/findings/catalog.py`): a stable rule code, a category, a severity and English and Arabic titles and descriptions for each finding. The service sends findings with these texts; the web app stores them as they are. Rules never change meaning under the same code: a new meaning gets a new code.
5. **Scoring version `2026.1`.** Category scores:
   - Performance, Accessibility and SEO: the PageSpeed mobile category scores (0–100), SEO adjusted by the HTML checks (each failed HTML check takes off points by severity, never below 0).
   - Mobile Experience: the average of the mobile performance score and a usability score (100, minus 60 without a viewport and 20 for small tap targets).
   - Technical Quality: 100 minus fixed penalties (no HTTPS 40, no redirect to HTTPS 15, a redirect chain 10, mixed content 10, a very large page 5, each broken link 5 up to 30). An error status on the homepage gives 0; a homepage that refused the scanner leaves the category `UNAVAILABLE`.
   - A category whose source failed is `UNAVAILABLE`; the overall score uses the remaining weights and is marked partial. Security and technology are reported, never scored.
   - Same input, same score: scoring is a pure function, tested with fixed inputs.
6. **Results delivery.** The worker posts the result to `POST /api/internal/assessments/{id}/result` with an HMAC-SHA256 signature over the timestamp and the body (maximum age 5 minutes), retried with backoff. The web app stores it once per attempt. If no result arrives, the web app asks `GET /v1/assessments/{id}`.
7. **Raw output in S3-compatible storage.** Locally a SeaweedFS container (like Mailpit; MinIO's container image is no longer published), reached with plain S3 requests signed in the service (SigV4), so any S3-compatible provider works. The provider for staging and production is chosen in M7 with hosting. The worker creates the bucket when it starts; without storage the result is still delivered. Raw PageSpeed JSON is gzip-compressed, stored under the assessment ID and kept 90 days (`AssessmentArtifact.expiresAt`).
8. *(Report promise changed by decision 0017.)* **Results page before the AI report (M5).** `/assessment/[token]` shows the live status, then the overall score, the five category scores with a short explanation, and what was and was not checked, followed by "Your full report will be sent by email after review." Findings are shown only in the admin until reports exist. The token is 18 random bytes; only its SHA-256 hash is stored, so the page cannot be guessed from an assessment ID and a database copy does not reveal working links. The page is never indexed and sends no referrer.
9. **Hosting country with DB-IP Lite** (country, CC BY 4.0, attribution in the docs): the file is downloaded into a data folder outside Git and refreshed monthly. Only the country is stored, with the assessment.
10. **PageSpeed quota (Level 0).** Counters in the assessment service's Redis:
   - a shared token bucket below Google's per-second limit;
   - daily budgets per use (public 60%, staff 30%, reserve 10% of `PAGESPEED_DAILY_QUOTA`);
   - log alerts at 50%, 80% and 95%;
   - when the public budget is used up, the PageSpeed categories are `UNAVAILABLE` (never estimated) and the result is partial;
   - a public assessment of the same normalized URL within 24 hours reuses the stored result if it is complete, not partial (checked in the web app, which owns the data).
11. **Signals (ASSESSMENT_ENGINE_EVOLUTION.md section 3)** stored with each assessment: PageSpeed latency and errors, the hosting country, lab and field LCP when Google has field data. The daily PageSpeed usage stays in Redis. The admin dashboard for them comes later; the data starts now.
12. **Admin views.** `/admin/assessments` (list and one assessment with every finding, its evidence, the limitations and the signals) and the assessments of a lead on its page, behind a new permission `assessments.read`.
13. **Background sweep in the web worker, every minute:** sends assessments the service did not accept (it was unreachable when the form was sent), asks the service about results more than 3 minutes late, and marks an assessment `FAILED` with `TIMEOUT` after 30 minutes. A job the service no longer knows (its Redis keeps no data across restarts) is sent again; a job that ended without a result is `FAILED` with `INTERNAL_ERROR`. The worker imports the module through `@/modules/assessments/jobs`, an entry without UI, so React code stays out of the worker bundle.
14. *(Replaced by decision 0017.)* **Public form at `/assessment`:** website address, business type, country, language of the report, name, business email, optional objective, and consent. Same protection as the contact form (honeypot, Turnstile when configured) and the limits of SECURITY.md section 4: 5 per hour and 20 per day per IP, 3 per day per email. A raw IP address as the website is refused.

## Alternatives Considered

- Running Lighthouse ourselves with headless Chrome: a browser cannot be held by the URL guard alone; planned later in a network-filtered sandbox (ARCHITECTURE.md 5.3). Not chosen for the first release.
- Keeping raw output in PostgreSQL: large JSON in the main database. Not chosen.
- Not keeping raw output: simpler, but old results could not be re-read with new rules. Not chosen.
- Showing the top findings to the visitor before review: more value now, but raw findings before a human or the reviewed report. Not chosen.
- MaxMind GeoLite2: needs an account and a license key. DB-IP Lite needs neither.
- Local storage: RustFS (newer, smaller track record) and Garage (more setup steps). SeaweedFS was chosen.
- The assessment ID in the status page address: simpler, but IDs are time-ordered and appear in logs. Not chosen.

## Consequences

- New service settings: `PAGESPEED_API_KEY`, `PAGESPEED_DAILY_QUOTA`, the S3 settings and the DB-IP file path. The web app needs no new settings: it never reads raw output.
- The local Docker setup gains SeaweedFS; its keys are `S3_ACCESS_KEY` and `S3_SECRET_KEY` in the root `.env`.
- The new tables Website, Assessment, AssessmentCategoryScore, AssessmentFinding and AssessmentArtifact follow DATABASE.md 4.3.
- A lead created by the assessment form moves to Assessment Pending, then to Assessment Completed when the result is stored.

## References

DEVELOPMENT_ROADMAP.md (M4); ARCHITECTURE.md sections 5 and 6.1; SECURITY.md sections 3 and 4; DATABASE.md 4.3; ASSESSMENT_ENGINE_EVOLUTION.md sections 2, 3 and Level 0; decision 0011.
