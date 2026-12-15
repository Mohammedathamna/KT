#!/usr/bin/env bash
# Egress filter for the assessment service (decision 0016, item 3; SECURITY.md 3.5).
#
# Traffic from the "scan" Docker network (bridge kt-scan, 172.31.250.0/24) may reach the
# public internet only. Private, loopback, link-local (cloud metadata), CGNAT, multicast and
# reserved destinations are dropped, and so is the host itself. This holds even if the
# application's own address checks have a bug.
#
# Run as root after Docker has started (the systemd unit egress-firewall.service does this at
# boot). Safe to run again: it rebuilds its own chain each time.
set -euo pipefail

BRIDGE=kt-scan
CHAIN=KT-SCAN-EGRESS

BLOCKED_V4=(
  0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8 169.254.0.0/16 172.16.0.0/12
  192.0.0.0/24 192.0.2.0/24 192.168.0.0/16 198.18.0.0/15 198.51.100.0/24
  203.0.113.0/24 224.0.0.0/4 240.0.0.0/4
)

if ! ip link show "$BRIDGE" >/dev/null 2>&1; then
  echo "Bridge $BRIDGE not found: start the stack first (docker compose up)." >&2
  exit 1
fi

# Forwarded traffic leaving the scan network.
iptables -N "$CHAIN" 2>/dev/null || iptables -F "$CHAIN"
iptables -A "$CHAIN" -m conntrack --ctstate ESTABLISHED,RELATED -j RETURN
for range in "${BLOCKED_V4[@]}"; do
  iptables -A "$CHAIN" -d "$range" -j DROP
done
iptables -A "$CHAIN" -j RETURN
iptables -D DOCKER-USER -i "$BRIDGE" -j "$CHAIN" 2>/dev/null || true
iptables -I DOCKER-USER 1 -i "$BRIDGE" -j "$CHAIN"

# Traffic from the scan network to the host itself (its public and private addresses, and
# Docker's own gateways). DNS to Docker's embedded resolver stays inside the container.
iptables -D INPUT -i "$BRIDGE" -m conntrack --ctstate NEW -j DROP 2>/dev/null || true
iptables -I INPUT 1 -i "$BRIDGE" -m conntrack --ctstate NEW -j DROP

# The scan network has no IPv6. If Docker ever gives it IPv6, drop it until rules exist.
if command -v ip6tables >/dev/null 2>&1; then
  ip6tables -D FORWARD -i "$BRIDGE" -j DROP 2>/dev/null || true
  ip6tables -I FORWARD 1 -i "$BRIDGE" -j DROP
  ip6tables -D INPUT -i "$BRIDGE" -j DROP 2>/dev/null || true
  ip6tables -I INPUT 1 -i "$BRIDGE" -j DROP
fi

echo "Egress filter active on $BRIDGE."
