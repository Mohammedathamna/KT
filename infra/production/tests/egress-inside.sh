#!/usr/bin/env bash
# Runs inside the throw-away Docker-in-Docker container of egress-test.sh. Never run it on a server.
set -uo pipefail
[[ -e /egress-test-container ]] || { echo "Only for egress-test.sh" >&2; exit 1; }
cd /work
bad=0
check() { # <description> <command...>
  local text=$1; shift
  if "$@" >/tmp/out 2>&1; then echo "ok   - $text"; else echo "FAIL - $text"; sed 's/^/       /' /tmp/out; bad=1; fi
}
refute() { local text=$1; shift; check "$text" bash -c '! "$@"' _ "$@"; }
count() { iptables -S "$1" | grep -cF -- "$2"; }
start_docker() { dockerd --dns 1.1.1.1 >/var/log/dockerd.log 2>&1 & for _ in $(seq 60); do docker info >/dev/null 2>&1 && return 0; sleep 0.5; done; tail /var/log/dockerd.log; return 1; }
stop_docker() { pkill -x dockerd; while pgrep -x dockerd >/dev/null; do sleep 0.2; done; }

echo "# Boot: the filter comes first, Docker second"
check "applies before Docker has ever started" ./egress-firewall.sh
check "Docker starts" start_docker
check "Docker keeps the filter in first place" ./egress-firewall.sh --verify

echo "# Deploy (stand-in images)"
docker load -q -i /images.tar >/dev/null
export ENV_FILE=/dev/null STATE_DIR=/etc/keep-track
mkdir -p "$STATE_DIR"
printf '#!/bin/sh\nexit ${FAKE_UNIT:-0}\n' > /usr/local/bin/systemctl; chmod +x /usr/local/bin/systemctl
# The stand-in images exist only here: there is nothing to pull.
mkdir -p /fake && printf '#!/bin/sh\ncase " $* " in *" pull "*) exit 0;; esac\nexec %s "$@"\n' "$(command -v docker)" > /fake/docker
chmod +x /fake/docker; export PATH=/fake:$PATH
V1=$(printf 'a%.0s' $(seq 40)); V2=$(printf 'b%.0s' $(seq 40))
FAKE_UNIT=1 refute "refuses when the boot unit is not enabled" ./deploy.sh "$V1"
check "deploys and passes the egress check" ./deploy.sh "$V1"
grep -E '^(ok|FAILED)' /tmp/out | sort | uniq -c | sort -rn | head -40
check "records the version" grep -qx "$V1" "$STATE_DIR/deployed-version"

echo "# Rules"
check "blocked ranges come before established connections" bash -c '
  last_drop=$(iptables -S KT-SCAN-EGRESS | grep -n "DROP" | tail -1 | cut -d: -f1)
  established=$(iptables -S KT-SCAN-EGRESS | grep -n "ESTABLISHED" | cut -d: -f1)
  (( last_drop < established ))'
for _ in 1 2 3; do ./egress-firewall.sh >/dev/null; done
check "running it again adds nothing" test "$(count DOCKER-USER KT-SCAN-EGRESS)/$(count INPUT KT-SCAN-HOST)" = 1/1
iptables -I DOCKER-USER 1 -j RETURN
refute "a rule placed before the filter is noticed" ./egress-firewall.sh --verify
check "and repaired" ./egress-firewall.sh
iptables -D DOCKER-USER -j RETURN; iptables -D KT-SCAN-EGRESS -d 169.254.0.0/16 -j DROP
refute "a missing range is noticed" ./egress-firewall.sh --verify
check "and repaired" ./egress-firewall.sh

echo "# A connection to a blocked address opened before the filter existed"
docker network create --subnet 10.77.0.0/24 private >/dev/null
docker run -d --name private --network private --ip 10.77.0.10 --entrypoint python keep-track-test/python -c '
import socket
s = socket.create_server(("", 9000))
while True:
    c, _ = s.accept()
    while c.recv(1): c.sendall(b"x")' >/dev/null
# Docker isolates networks from each other; a private address outside Docker would not be. Open the way.
iptables -I DOCKER-USER 1 -i kt-scan -d 10.77.0.0/24 -j ACCEPT; iptables -I DOCKER-USER 1 -s 10.77.0.0/24 -j ACCEPT
iptables -t raw -F
docker compose exec -T assessment-worker python -u -c '
import socket, time
s = socket.create_connection(("10.77.0.10", 9000), timeout=3); print("connected", flush=True)
for _ in range(40):
    s.sendall(b"x"); s.recv(1); time.sleep(0.25)' >/tmp/old 2>&1 &
sleep 2
check "the test connection was open" grep -q connected /tmp/old
refute "and still works without the filter" grep -q Timeout /tmp/old
./egress-firewall.sh >/dev/null
sleep 5
check "it is cut as soon as the filter is applied" grep -qi "timed out\|TimeoutError" /tmp/old
iptables -D DOCKER-USER -i kt-scan -d 10.77.0.0/24 -j ACCEPT; iptables -D DOCKER-USER -s 10.77.0.0/24 -j ACCEPT
docker rm -f private >/dev/null; docker network rm private >/dev/null

echo "# Reboot: rules are gone, Docker restarts the containers itself"
stop_docker
iptables -F; iptables -X 2>/dev/null; ip6tables -F 2>/dev/null
check "filter first" ./egress-firewall.sh
check "Docker again" start_docker
sleep 3
check "the scanner is running and still filtered" ./check-egress.sh

echo "# A failed check"
sed -i 's/open=1.1.1.1:443/blocked=1.1.1.1:443/' check-egress.sh
refute "fails the deploy" ./deploy.sh "$V2"
cp /tmp/out /tmp/failed-deploy
check "names the version to go back to" grep -q "deploy.sh $V1" /tmp/failed-deploy
check "keeps the recorded version" grep -qx "$V1" "$STATE_DIR/deployed-version"
check "stops the scanner and keeps the website" bash -c '
  running=$(docker compose ps --services --status running)
  ! grep -q assessment- <<<"${running//redis-assessment/}" && grep -qx web <<<"$running"'
exit $bad
