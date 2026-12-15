#!/bin/sh
# Restore test (decision 0016, item 7): restores the latest database backup into a NEW, empty
# database (RESTORE_DATABASE, default keep_track_restore) on the same server and compares row
# counts with the live database. The live database is never touched.
set -eu
TARGET=${RESTORE_DATABASE:-keep_track_restore}
case "$TARGET" in "$PGDATABASE") echo "Refusing to restore over the live database." >&2; exit 1;; esac

started=$(date +%s)
snapshot=$(restic snapshots --tag database --latest 1 --json | sed -n 's/.*"short_id":"\([^"]*\)".*/\1/p' | head -n1)
[ -n "$snapshot" ] || { echo "No database backup found." >&2; exit 1; }
echo "Restoring snapshot $snapshot into database $TARGET"

psql -v ON_ERROR_STOP=1 -d postgres -c "DROP DATABASE IF EXISTS \"$TARGET\"" -c "CREATE DATABASE \"$TARGET\""
restic dump "$snapshot" database.dump | pg_restore --no-owner --no-privileges --exit-on-error -d "$TARGET"

count() {
  psql -At -d "$1" -c "SELECT string_agg(t || '=' || n, ' ' ORDER BY t) FROM (
    SELECT 'Lead' t, count(*) n FROM \"Lead\" UNION ALL
    SELECT 'Assessment', count(*) FROM \"Assessment\" UNION ALL
    SELECT 'User', count(*) FROM \"User\" UNION ALL
    SELECT 'AuditLog', count(*) FROM \"AuditLog\") c"
}
live=$(count "$PGDATABASE"); restored=$(count "$TARGET")
echo "live:     $live"
echo "restored: $restored"
echo "Restore took $(( $(date +%s) - started )) seconds."
echo "Rows written after the backup ran make the live counts higher; the restored counts must not be higher."
if [ "${KEEP_RESTORED:-no}" != "yes" ]; then
  psql -d postgres -c "DROP DATABASE \"$TARGET\"" >/dev/null
  echo "Test database $TARGET removed."
fi
