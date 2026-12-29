#!/usr/bin/env bash
# Deploy one commit to production (decisions 0016, item 4, and 0018).
#   sudo ./deploy.sh <commit-sha>
# 1. Pull that commit's images (built and pushed by CI after all checks passed).
# 2. Run the database migrations as a one-off job. Stop here if they fail: the running
#    version keeps serving.
# 3. Apply the egress filter, before any new scanner container starts.
# 4. Start the new version and wait until every service is healthy.
# 5. Check the egress filter from inside the scanner. If it fails, the scanner is stopped.
# The version counts as deployed only after all of this. To roll back, deploy the previous commit.
set -euo pipefail
cd "$(dirname "$0")"

VERSION=${1:?usage: deploy.sh <commit-sha>}
[[ $VERSION =~ ^[0-9a-f]{40}$ ]] || { echo "Give the full 40-character commit SHA." >&2; exit 1; }
ENV_FILE=${ENV_FILE:-/etc/keep-track/production.env}
STATE_DIR=${STATE_DIR:-/etc/keep-track}
export KT_VERSION=$VERSION
compose() { docker compose -f compose.yml --env-file "$ENV_FILE" "$@"; }
previous=$(cat "$STATE_DIR/deployed-version" 2>/dev/null || true)

# One deploy at a time.
exec 9>"$STATE_DIR/deploy.lock"
flock -n 9 || { echo "Another deploy is running." >&2; exit 1; }

fail() {
  echo "DEPLOY FAILED: $1" >&2
  if [[ -n $previous && $previous != "$VERSION" ]]; then
    echo "To go back to the last good version: sudo ./deploy.sh $previous" >&2
  fi
  exit 1
}

# After a reboot the filter must come before Docker's containers.
systemctl is-enabled --quiet keep-track-egress.service || fail "keep-track-egress.service is not enabled (OPERATIONS.md section 3)"

echo "==> Pulling images for $VERSION"
compose --profile migrate pull migrate web web-worker assessment-api assessment-worker || fail "images not pulled"

echo "==> Starting databases"
compose up -d --wait --wait-timeout 120 postgres redis redis-assessment seaweedfs || fail "databases not healthy"

echo "==> Running migrations"
compose --profile migrate run --rm migrate || fail "migrations failed; the running version was not changed"

echo "==> Applying the egress filter"
./egress-firewall.sh || fail "egress filter not active; nothing was started"

echo "==> Starting the new version"
compose up -d --remove-orphans --wait --wait-timeout 240 || fail "a service is not healthy (docker compose ps, docker compose logs <service>)"
compose exec -T web node -e "fetch('http://127.0.0.1:3000/api/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" ||
  fail "the web app is not ready (docker compose logs web)"

echo "==> Checking the egress filter from the scanner"
if ! ./check-egress.sh; then
  compose stop assessment-worker assessment-api
  fail "the egress check failed; the scanner was stopped, the website keeps running"
fi

if [[ -n $previous && $previous != "$VERSION" ]]; then echo "$previous" > "$STATE_DIR/previous-version"; fi
echo "$VERSION" > "$STATE_DIR/deployed-version"
echo "==> Deployed $VERSION"
