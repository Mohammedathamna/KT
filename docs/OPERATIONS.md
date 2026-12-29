# Keep Track — Production Operations

This runbook covers the production server, deploys, backups and monitoring. The design is in decision 0016. Local development is in SETUP.md.

# 1. What Runs Where

One Ubuntu 24.04 LTS server (at least 4 vCPU and 8 GB of memory) runs `infra/production/compose.yml`:

| Service | Image | Networks | Public |
|---|---|---|---|
| caddy | caddy | edge | ports 80 and 443 |
| web | `keep-track/web` | edge, web, assessment | through Caddy |
| web-worker | `keep-track/worker` | web, assessment | no |
| postgres, redis | official | web | no |
| assessment-api, assessment-worker | `keep-track/assessment` | assessment (internal), scan (filtered) | no |
| redis-assessment, seaweedfs | official | assessment (internal) | no |
| migrate | `keep-track/migrate` | web | one-off, before each deploy |
| backup | built from `infra/production/backup` | web | nightly |

Files on the server:
- `/srv/keep-track/production/`: a copy of `infra/production` from the repository.
- `/etc/keep-track/production.env`: all settings and secrets, root only (mode 600). Template: `infra/production/production.env.example`.
- `/etc/keep-track/caddy/`: optional Caddy snippets, for example the rehearsal password.
- `/srv/keep-track/geo/`: the optional DB-IP country file (SETUP.md).

# 2. Accounts the Founder Opens

The founder opens and pays for each account and keeps its sign-in. Claude does not create accounts.

1. The server and object storage for backups, in another region (for example Hetzner or DigitalOcean).
2. The domain. DNS records are listed in section 4.
3. Postmark: one server with a sending domain.
4. Sentry: two projects (web, assessment), one uptime monitor, one cron monitor.
5. Cloudflare Turnstile: one widget for the domain.
6. Google Cloud: a PageSpeed Insights API key.
7. The Claude Console: an API key for reports, with data retention set as needed.
8. GitHub: a token with only `read:packages`, so the server can pull images.

# 3. Preparing the Server (once)

1. Create the server with an SSH key; do not set a root password.
2. Turn off password sign-in in `/etc/ssh/sshd_config` (`PasswordAuthentication no`).
3. Firewall: `ufw default deny incoming`, `ufw allow 22,80,443/tcp`, `ufw allow 443/udp`, `ufw enable`.
   - Docker publishes ports past ufw. Only Caddy publishes ports in compose.yml, so this is safe.
4. Install unattended security updates (`unattended-upgrades`) and Docker Engine with the compose plugin, from Docker's own repository.
5. Copy `infra/production` to `/srv/keep-track/production`.
6. Create `/etc/keep-track/production.env` from the template, then `chmod 600` it.
   - Generate every secret separately with `openssl rand -hex 32`.
   - Keep `RESTIC_PASSWORD` in the founder's password manager as well: without it, backups cannot be read.
7. Sign in to the image registry: `docker login ghcr.io -u <github-user>` with the `read:packages` token.
8. Install the timers:
   ```
   cp systemd/*.service systemd/*.timer /etc/systemd/system/
   systemctl daemon-reload
   systemctl enable --now keep-track-backup.timer keep-track-egress.service
   ```
   - `keep-track-egress.service` runs before Docker at every boot, and Docker requires it. If the filter cannot be applied, no container starts: check `systemctl status keep-track-egress docker`.
   - The server must use public DNS resolvers. The filter blocks private ones, and then no website can be assessed.

# 4. Domain and Email Records

At the domain registrar:
- `A` (and `AAAA` if the server has IPv6) for the domain and for `www`, both pointing to the server.
- From Postmark: the DKIM record and the Return-Path `CNAME`.
- SPF: `v=spf1 include:spf.mtasv.net ~all`.
- DMARC: `_dmarc` TXT `v=DMARC1; p=quarantine; rua=mailto:<founder address>`.

Caddy requests the HTTPS certificates when the domain points to the server.

# 5. Deploying

CI pushes images for every commit on `main` after all checks pass. To deploy a commit:

```
cd /srv/keep-track/production
sudo ./deploy.sh <full commit SHA>
```

The script:
1. pulls the images;
2. runs the migrations as a one-off job, and stops if they fail (the running version keeps serving);
3. applies the egress filter, and stops if it is not active;
4. starts the new version and waits until every service is healthy;
5. runs `check-egress.sh` from inside the scanner. If it fails, the scanner is stopped, the website keeps running and the deploy fails.

Only then is the commit written to `/etc/keep-track/deployed-version`; the one before it is in `previous-version`.

Before a deploy with a migration, run a backup first (section 7).

**Rolling back:**
- Run `deploy.sh` with the previous commit. A failed deploy prints the exact command. It does not roll back by itself.
- Migrations only move forward, and the previous version must keep working with the new database. A migration that removes or renames data needs its own plan, written in its pull request, before it is merged.

# 6. Rehearsal and Launch (decision 0016, item 9)

1. Before the first deploy, protect the whole site with a password:
   ```
   docker run --rm caddy:2.10-alpine caddy hash-password --plaintext '<password>'
   echo 'basic_auth { rehearsal <hash> }' > /etc/keep-track/caddy/rehearsal.caddy
   ```
2. Deploy. Create the first SUPER_ADMIN, then run through the launch checklist (section 9) with test data.
3. When the founder approves:
   - remove the test data (leads, assessments, reports, proposals, projects);
   - delete `rehearsal.caddy`;
   - run `docker compose -f compose.yml --env-file /etc/keep-track/production.env restart caddy`.

# 7. Backups and Restore

- **Nightly** (02:30 UTC): `keep-track-backup.timer` runs the `backup` job.
  - It writes a database dump and the raw assessment output into the restic repository, encrypted.
  - It keeps 7 daily, 4 weekly and 6 monthly copies, and checks part of the stored data.
  - It reports to the Sentry cron monitor; Sentry alerts if a backup fails or does not run.
- **Run one now:** `systemctl start keep-track-backup.service`, then `journalctl -u keep-track-backup`.
- **Restore test** (before launch, then every three months):
  ```
  docker compose -f compose.yml --env-file /etc/keep-track/production.env --profile ops run --rm --entrypoint restore.sh backup
  ```
  - It restores the latest backup into a new database, `keep_track_restore`, and compares row counts with the live database.
  - Then it removes the test database. The live database is never touched.
  - Write the date and the time it took in section 10.
- **Full recovery on a new server:**
  1. Prepare the server (section 3).
  2. Start only `postgres`.
  3. Restore with `restic dump <snapshot> database.dump | pg_restore -d <live database>`, and restore the SeaweedFS data with `restic restore`.
  4. Deploy the last version.
  5. Point the domain to the new server.

# 8. Monitoring and Alerts

| What | Where | Alert |
|---|---|---|
| Application errors and logged errors (all four containers) | Sentry projects | new issue, error spike |
| Workers | container health: `docker compose ps` (web-worker: a healthy minute in the last 3 minutes; assessment-worker: its record in Redis) | none by itself; a stopped worker shows as `unhealthy` |
| Queues | the web worker checks every minute | Sentry: "queue is stuck" when a job waits more than 10 minutes |
| Report work | the web worker's sweep (decision 0018) | Sentry: "report work given up", "the report email may or may not have been sent" |
| Site availability | Sentry uptime monitor on `https://<domain>/api/health/ready` | down for 2 checks |
| Nightly backup | Sentry cron monitor (`BACKUP_CHECKIN_URL`) | failed or missed |
| Disk space, memory | the provider's server graphs | disk above 80 % |

**When a report needs attention** (marked in `/admin/reports`):
- *Waiting:* the queue was unavailable. It is tried again every minute; nothing to do unless Redis stays down.
- *The email may already have been sent:* look for it in Postmark's activity. If it went out, tell the visitor to use that link; it works. Otherwise press "Try again".
- *Refused or no contact:* correct the contact on the lead, then press "Try again".

Container logs are JSON, rotated at 10 MB × 5 files per container: `docker compose logs <service>`.

# 9. Launch Checklist (SECURITY.md section 14)

On the deployed server:
- Reboot the server once, then run `sudo ./check-egress.sh` (every deploy runs it too): public addresses open; internal, metadata and the server's own addresses blocked; the web app reachable on the private network.
- Security headers: `curl -sI https://<domain>/en` shows HSTS, CSP with a nonce, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy and no `Server` header.
- `https://<domain>/api/internal/...` answers 404 from outside.
- A restore test (section 7) has passed.
- Turnstile appears on the contact and assessment forms.
- A test email from Postmark reaches an inbox, not spam.

# 10. Log

| Date | What | Result |
|---|---|---|
| | | |
