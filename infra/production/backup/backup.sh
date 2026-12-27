#!/bin/sh
# Encrypted backup of the database and the raw assessment output (decision 0016, item 7).
# Environment: PG* (database), RESTIC_REPOSITORY, RESTIC_PASSWORD, AWS_* (object storage),
# optional BACKUP_CHECKIN_URL (Sentry cron monitor; alerts when a backup fails or is missed).
set -eu

checkin() {
  [ -n "${BACKUP_CHECKIN_URL:-}" ] || return 0
  curl -fsS --max-time 10 -o /dev/null "${BACKUP_CHECKIN_URL}?status=$1" || true
}
trap 'checkin error' EXIT
checkin in_progress

restic cat config >/dev/null 2>&1 || restic init

# Custom format: compressed, restored with pg_restore. restic runs pg_dump itself: when the dump
# fails, restic fails too and stores nothing, so a cut-off dump never becomes the latest backup.
restic backup --stdin-from-command --stdin-filename database.dump --tag database --host keep-track \
  -- pg_dump --format=custom --no-owner --no-privileges

restic backup /seaweedfs --tag objects --host keep-track

restic forget --prune --keep-daily 7 --keep-weekly 4 --keep-monthly 6 --host keep-track
restic check --read-data-subset=5%

trap - EXIT
checkin ok
echo "Backup finished."
