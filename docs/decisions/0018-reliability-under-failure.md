# 0018. Work and limits that survive failures

- **Status:** Accepted
- **Date:** 2026-12-27
- **Decided by:** Engineering proposal from the security and reliability review of commit `e633f3c`. The founder approved it on 2026-12-29.

## Context

A review looked at what happens when Redis, a worker or the mail server fails:
- an approved report stayed approved forever, with no button to send it, when its job could not be queued;
- a failed request to write a report was shown as "queued";
- every rate limit disappeared while Redis was unavailable;
- the limit of 2 requests per second to a website held for one assessment only, not for several at once;
- the egress filter let existing connections to internal addresses continue, and started after the scanner.

Both Redis instances keep no data across restarts, so nothing that must not be lost may exist only there.

## Decision

1. **The report row is the record of work to do** (a transactional outbox inside `AIReport`).
   - The approval or rewrite and the request for work are saved in one update. A queue job only wakes a worker.
   - A worker takes a lease of 5 minutes and renews it. Only the holder of the lease can store a result, so two jobs never write or send the same report.
   - Every minute the worker queues requested work that has no job, or whose job is older than 15 minutes. After 8 starts the work is given up and shown to the team.
2. **An email is sent at most once without a person deciding.**
   - Email cannot be part of a database transaction. The start of the delivery is saved first.
   - An email the mail server refused is tried again. When nobody can tell whether it went out (connection lost, worker died), sending stops, and the admin shows it with "Try again".
3. **The worker's minute tasks run from a timer in the worker**, not from a schedule stored in Redis, which a Redis restart deletes.
4. **Rate limits have a policy for outages, per operation.**
   - Every process then counts for itself, with the same limit per visitor.
   - Anonymous operations also get a total limit for all visitors together.
   - Sign-in has no total limit, so a flood cannot lock the team out. Better Auth's account lockout applies as well.
5. **The scanner's limit per host is shared through Redis** by all assessments and workers.
   - A request waits at most 30 seconds for its turn. A link that got no turn is left out, never reported as broken.
   - Without Redis, each worker process keeps the limit by itself.
6. **The 24-hour reuse stays per page address** (decision 0012, item 6). Another path of the same website is another page and is measured. The documents that said "website" are corrected.
7. **The egress filter comes before the scanner.**
   - It is applied before Docker starts at boot, and before containers start in a deploy. If it fails, nothing starts.
   - Blocked ranges come before established connections. The host is unreachable from both networks of the scanner.
   - Every deploy runs `check-egress.sh`. If it fails, the scanner is stopped and the deploy fails.
8. **Logged errors reach Sentry** from all four containers: the fixed log message, the error's class and code, and the place in the code. Never the error's own text, which can hold personal data.

## Alternatives Considered

- A separate outbox table: more general, but only reports need it today, and the row lock on the report is needed anyway.
- Persistence for Redis: fewer lost jobs, but approval and queueing would still be two steps that can come apart.
- Refusing all public forms while Redis is down: safe, but it turns a small outage into lost customers.
- Reuse per host: a visitor who asks about one page would get the result of another.
- Starting the scanner containers with a separate systemd unit after the filter: the website would survive a filter failure at boot, but every Docker restart would need extra handling.

## Consequences

- The migration `20261227120000_report_work` only adds columns. The previous version keeps working with it, so a rollback is possible.
- Reports that are approved but not sent when the migration runs are marked for the team to check, because the old data cannot tell whether the email went out.
- During a Redis outage the limits are per process: with several web processes the total would be higher.
- When the filter cannot be applied at boot, the whole site stays down until someone looks.
- The new-lead email is still queued without this protection. The lead itself is saved and visible in the admin.

## References

- Decisions 0011, 0012, 0013 and 0016
- SECURITY.md sections 3.4, 3.5, 4 and 11
- OPERATIONS.md sections 3, 5 and 8
