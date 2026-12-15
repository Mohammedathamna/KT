#!/usr/bin/env bash
# Deploy one commit to production (decision 0016, item 4).
#   sudo ./deploy.sh <commit-sha>
# 1. Pull that commit's images (built and pushed by CI after all checks passed).
# 2. Run the database migrations as a one-off job. Stop here if they fail: the running
#    version keeps serving.
# 3. Start the new version and wait until the web app reports ready.
set -euo pipefail
cd "$(dirname "$0")"

VERSION=${1:?usage: deploy.sh <commit-sha>}
[[ $VERSION =~ ^[0-9a-f]{40}$ ]] || { echo "Give the full 40-character commit SHA." >&2; exit 1; }
ENV_FILE=${ENV_FILE:-/etc/keep-track/production.env}
compose() { KT_VERSION=$VERSION docker compose -f compose.yml --env-file "$ENV_FILE" "$@"; }

echo "==> Pulling images for $VERSION"
compose --profile migrate pull migrate web web-worker assessment-api assessment-worker

echo "==> Starting databases"
compose up -d postgres redis redis-assessment seaweedfs

echo "==> Running migrations"
compose --profile migrate run --rm migrate

echo "==> Starting the new version"
compose up -d --remove-orphans

echo "==> Waiting for the web app"
for _ in $(seq 1 30); do
  if compose exec -T web node -e "fetch('http://127.0.0.1:3000/api/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"; then
    echo "$VERSION" > /etc/keep-track/deployed-version
    ./egress-firewall.sh
    echo "==> Deployed $VERSION"
    exit 0
  fi
  sleep 5
done
echo "The web app did not become ready. Check: docker compose logs web" >&2
exit 1
