#!/usr/bin/env bash
# Verifies the egress filter from the running assessment containers (SECURITY.md 3.5 and 14).
# deploy.sh runs it after every deploy; run it by hand at any time: sudo ./check-egress.sh
#
# A public address must be reachable. Internal, metadata and the server's own addresses must not
# answer at all: "refused" means that the packet arrived, so only a time-out counts as blocked.
set -uo pipefail
cd "$(dirname "$0")"
ENV_FILE=${ENV_FILE:-/etc/keep-track/production.env}
export KT_VERSION=${KT_VERSION:-$(cat /etc/keep-track/deployed-version 2>/dev/null || echo none)}
compose() { docker compose -f compose.yml --env-file "$ENV_FILE" "$@"; }

failed=0
./egress-firewall.sh --verify || failed=1

# Every IPv4 address of the server, Docker's gateways included.
host_targets=()
while read -r address; do host_targets+=("$address:22"); done < <(
  ip -4 -o addr show scope global | awk '{ split($4, a, "/"); print a[1] }'
)

probe='
import socket, sys
from concurrent.futures import ThreadPoolExecutor

def connect(target):
    host, port = target.split("=")[-1].rsplit(":", 1)
    try:
        with socket.create_connection((host, int(port)), timeout=4):
            return "open"
    except TimeoutError:
        return "blocked"
    except OSError as error:
        return type(error).__name__

expected = {target: target.split("=")[0] for target in sys.argv[1:]}
with ThreadPoolExecutor(16) as pool:
    results = dict(zip(expected, pool.map(connect, expected)))
bad = 0
for target, result in results.items():
    ok = result == expected[target]
    bad += not ok
    print(("ok    " if ok else "FAILED"), target.split("=")[1], "->", result)
sys.exit(1 if bad or not results else 0)
'
# The name also shows that DNS works for the scanner.
targets=(open=1.1.1.1:443 open=one.one.one.one:443 blocked=169.254.169.254:80 blocked=10.0.0.1:80 blocked=172.17.0.1:80 blocked=192.168.1.1:80 blocked=100.64.0.1:80)
for service in assessment-worker assessment-api; do
  echo "== from $service"
  compose exec -T "$service" python -c "$probe" "${targets[@]}" open=web:3000 open=redis-assessment:6379 "${host_targets[@]/#/blocked=}" || failed=1
done

# The private route still works in the other direction: the web app and its worker call the API.
for service in web web-worker; do
  if compose exec -T "$service" node -e "fetch('http://assessment-api:8000/health',{signal:AbortSignal.timeout(5000)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"; then
    echo "ok     $service -> assessment-api"
  else
    echo "FAILED $service -> assessment-api"; failed=1
  fi
done

if (( failed )); then echo "EGRESS CHECK FAILED" >&2; exit 1; fi
echo "Egress check passed."
