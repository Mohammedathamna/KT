# 0016. Production hosting and operations (first release)

- **Status:** Accepted
- **Date:** 2026-12-14
- **Decided by:** Engineering proposal (milestone M7). The founder chose one VPS with Docker and Postmark on 2026-12-14 and approved the decision on 2026-12-15. The domain is not registered yet.

## Context

Milestone M7 (DEVELOPMENT_ROADMAP.md) needs a production deployment with backups, monitoring alerts and a tested restore. The hosting provider was the open decision 1 in ARCHITECTURE.md section 14, and the email provider was open decision 2.

ARCHITECTURE.md section 12 sets the requirements:
- four containers: web app, web worker, assessment API, assessment worker;
- the assessment service is reachable only from the web app's private network;
- an egress filter for the assessment worker;
- migrations run before the new version starts, never by the app at startup.

SECURITY.md section 14 is the launch checklist. The first release has few users, one founder and no operations team, so the setup must be cheap and simple to run, and it must keep the security properties of the design.

## Decision

1. **One Linux VPS with Docker Compose.**
   - Ubuntu 24.04 LTS, at least 4 vCPU and 8 GB of memory. The founder picks the provider (for example Hetzner or DigitalOcean) and the region when buying.
   - The production stack is `infra/production/compose.yml`. It uses the same Dockerfiles and the same networks as the local `infra/docker-compose.yml`.
   - PostgreSQL 16, both Redis instances and SeaweedFS (raw assessment output, decision 0012) run on the server. None of them publishes a port.
2. **Caddy is the only public entry.**
   - It serves HTTPS with automatic certificates, for both the domain and `www`, and redirects HTTP to HTTPS.
   - It does not forward `/api/internal/*`, so the callback route is reachable only from the private network (SECURITY.md 3.7).
   - The host firewall (ufw) allows only 22, 80 and 443. SSH accepts keys only.
3. **Egress filter at the network layer** (SECURITY.md 3.5):
   - The assessment worker has internet access only through its own Docker network, `scan` (bridge `kt-scan`, subnet 172.31.250.0/24).
   - Host firewall rules in the `DOCKER-USER` chain drop traffic from that network to private, loopback, link-local (including cloud metadata), CGNAT, multicast and reserved ranges, and to the host itself.
   - Redis and the web callback stay on the internal `assessment` network, which has no internet access.
   - The rules are applied by `infra/production/egress-firewall.sh` and checked from the deployed worker (launch checklist).
4. **Images are built in CI and pulled by the server.**
   - On every push to `main`, CI pushes the web, worker, migrate and assessment images to the private GitHub Container Registry, tagged with the commit.
   - `infra/production/deploy.sh <commit>` runs on the server. It pulls the images, runs the one-off `migrate` job, starts the new version only if the migration succeeded, and waits for the health checks.
   - This replaces "migrations run in CI" in ARCHITECTURE.md: they run in the deploy step, still before the new version and never at app startup.
   - The deploy is started by hand at first. Automatic deploys come later.
5. **Secrets live in one file on the server:** `/etc/keep-track/production.env`, owned by root, mode 600. It is never in Git or in an image. A VPS has no secret manager; this replaces "secret manager" in SECURITY.md 9 for the first release.
6. **Email through Postmark (SMTP).**
   - The code does not change, only `SMTP_URL` and `EMAIL_FROM`.
   - The domain gets SPF, DKIM and DMARC records before the first email is sent.
7. **Backups with restic, encrypted, to off-site object storage.**
   - Every night: a `pg_dump` of the database and the SeaweedFS data go to an S3-compatible bucket in another region, at the same provider or another.
   - restic encrypts them before upload. The key is kept by the founder outside the server as well.
   - Retention: 7 daily, 4 weekly, 6 monthly.
   - The provider's weekly server snapshots are an extra layer, not the backup.
   - A restore is tested before launch and then every three months (`infra/production/restore.sh` into a separate database).
8. **Monitoring with Sentry** (already in both apps), so there is one account to watch:
   - errors from all four containers, with personal data scrubbing;
   - an uptime monitor on `/api/health/ready`;
   - a cron monitor (check-in) for the nightly backup, which alerts when a backup fails or does not run.
   - Alerts go to the founder by email.
9. **No permanent staging environment in the first release.**
   - The first deployment is the rehearsal: it runs on the production server with test data, behind a password at Caddy, until the founder approves it.
   - The test data is then removed and the site opens.
   - A permanent staging environment comes with the customer portal (Phase 3) or when there is a second engineer.
10. **Before the domain exists**, everything except the HTTPS certificates, email records and public checks is prepared and tested locally. Connecting the domain is the last step.

## Alternatives Considered

- **AWS in a Gulf region (Bahrain or UAE).** Managed database and backups, and data close to customers, but several times the cost and much more setup. It may become the right home when a customer or a law requires data residency in the region.
- **A managed platform (Render, Railway).** Easier deploys, but limited control over the assessment worker's outbound traffic, which SECURITY.md requires.
- **Building images on the server.** No registry is needed, but builds compete with the live site for memory, and each server build can differ from what CI tested.
- **An egress proxy (for example Smokescreen) instead of firewall rules.** It needs code changes in the assessment service, which connects to checked addresses directly and ignores proxy settings (`trust_env=False`).
- **Resend for email.** A good option too; Postmark was chosen for its focus on transactional email and deliverability.

## Consequences

- The server is a single point of failure. Recovery is a restore on a new server, measured during the restore test (target: under 4 hours, losing at most one day of data).
- Operating system updates, Docker updates and disk space are our job. Unattended security updates are enabled.
- Accounts the founder opens and pays for:
  - the VPS and object storage;
  - the domain;
  - Postmark;
  - Sentry;
  - Cloudflare Turnstile (required in production by `src/lib/env.ts`);
  - a Google Cloud key for PageSpeed;
  - the Claude API key.
- Data protection law: the region chosen for the server and the backups must be checked in the legal review for each target country (SECURITY.md 12).
- ARCHITECTURE.md sections 12 and 14 and SECURITY.md sections 9 and 14 are updated.

## References

- ARCHITECTURE.md sections 12 and 14
- SECURITY.md sections 3.5, 3.7, 9, 11 and 14
- DEVELOPMENT_ROADMAP.md, M7
- Decisions 0011 (email, Turnstile), 0012 (raw output storage)
