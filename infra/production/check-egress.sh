#!/usr/bin/env bash
# Launch checklist (SECURITY.md 14): verify the egress filter from the deployed assessment worker.
# A public address must be reachable; internal and metadata addresses must not be.
set -uo pipefail
cd "$(dirname "$0")"
ENV_FILE=${ENV_FILE:-/etc/keep-track/production.env}

probe() {
  docker compose -f compose.yml --env-file "$ENV_FILE" exec -T assessment-worker python -c "
import socket, sys
s = socket.socket(); s.settimeout(3)
try:
    s.connect(('$1', $2)); print('open')
except Exception as e:
    print('blocked', type(e).__name__)
"
}

failed=0
result=$(probe 1.1.1.1 443); echo "public 1.1.1.1:443 -> $result"
[[ $result == open ]] || failed=1
for target in "169.254.169.254 80" "10.0.0.1 80" "172.17.0.1 80" "192.168.1.1 80" "127.0.0.1 8000"; do
  # shellcheck disable=SC2086
  result=$(probe $target); echo "internal ${target/ /:} -> $result"
  [[ $result == open ]] && failed=1
done
host_ip=$(curl -s --max-time 5 https://api.ipify.org || true)
if [[ -n $host_ip ]]; then
  result=$(probe "$host_ip" 22); echo "server's own address $host_ip:22 -> $result"
  [[ $result == open ]] && failed=1
fi
# The internal network still works: the web app's callback address.
result=$(probe web 3000); echo "web app (private network) web:3000 -> $result"
[[ $result == open ]] || failed=1

if (( failed )); then echo "EGRESS CHECK FAILED"; exit 1; fi
echo "Egress check passed."
