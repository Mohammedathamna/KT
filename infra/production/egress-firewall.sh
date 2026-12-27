#!/usr/bin/env bash
# Egress filter for the assessment service (decisions 0016, item 3, and 0018; SECURITY.md 3.5).
#
# Traffic from the "scan" Docker network (bridge kt-scan, 172.31.250.0/24) may reach the
# public internet only. Private, loopback, link-local (cloud metadata), CGNAT, multicast and
# reserved destinations are dropped, and so is the host itself. This holds even if the
# application's own address checks have a bug.
#
# The rules name the bridge, which does not have to exist yet. So they are in place before the
# scanner starts: the systemd unit runs this before Docker at boot, and deploy.sh runs it before
# starting containers. Safe to run at any time: rules are replaced in one step, and there is no
# moment without a filter.
#
#   sudo ./egress-firewall.sh            apply, then verify
#   sudo ./egress-firewall.sh --verify   only verify (exit code 1 when something is missing)
set -euo pipefail

BRIDGE=kt-scan
# The internal network of the assessment service. It has no internet access, but Docker gives the
# host an address on it, so the scanner could reach the host there.
INTERNAL_BRIDGE=kt-assessment
CHAIN=KT-SCAN-EGRESS
HOST_CHAIN=KT-SCAN-HOST

BLOCKED_V4=(
  0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8 169.254.0.0/16 172.16.0.0/12
  192.0.0.0/24 192.0.2.0/24 192.168.0.0/16 198.18.0.0/15 198.51.100.0/24
  203.0.113.0/24 224.0.0.0/4 240.0.0.0/4
)

has_ipv6() { [[ -e /proc/net/if_inet6 ]] && command -v ip6tables >/dev/null 2>&1; }

# The filter's own chain, in the exact form `iptables -S` prints. Blocked destinations come
# first: a connection opened before the filter existed is cut as well.
expected_chain() {
  echo "-N $CHAIN"
  local range
  for range in "${BLOCKED_V4[@]}"; do echo "-A $CHAIN -d $range -j DROP"; done
  echo "-A $CHAIN -m conntrack --ctstate RELATED,ESTABLISHED -j RETURN"
  echo "-A $CHAIN -j RETURN"
}

# Traffic from the scanner's networks to the host itself (its public and private addresses, and
# Docker's own gateways). DNS to Docker's embedded resolver stays inside the container.
expected_host_chain() {
  echo "-N $HOST_CHAIN"
  echo "-A $HOST_CHAIN -i $BRIDGE -j DROP"
  echo "-A $HOST_CHAIN -i $INTERNAL_BRIDGE -j DROP"
}

is_first() { # <iptables command> <chain> <rule...>
  local cmd=$1 chain=$2; shift 2
  [[ "$("$cmd" -w -S "$chain" 1 2>/dev/null)" == "-A $chain $*" ]]
}

# Puts a rule first in a chain. The new copy is added before old ones are removed.
ensure_first() {
  local cmd=$1 chain=$2 number; shift 2
  is_first "$cmd" "$chain" "$@" || "$cmd" -w -I "$chain" 1 "$@"
  while number=$("$cmd" -w -S "$chain" | grep -- '^-A' | grep -nxF -- "-A $chain $*" | cut -d: -f1 | sed -n 2p) && [[ -n $number ]]; do
    "$cmd" -w -D "$chain" "$number"
  done
}

verify() {
  local ok=0
  if ! diff <(expected_chain) <(iptables -w -S "$CHAIN" 2>/dev/null) >/dev/null; then
    echo "The $CHAIN chain is missing or changed." >&2; ok=1
  fi
  is_first iptables DOCKER-USER -i "$BRIDGE" -j "$CHAIN" || { echo "DOCKER-USER does not start with the egress filter." >&2; ok=1; }
  is_first iptables INPUT -j "$HOST_CHAIN" || { echo "INPUT does not start with the host rules." >&2; ok=1; }
  if ! diff <(expected_host_chain) <(iptables -w -S "$HOST_CHAIN" 2>/dev/null) >/dev/null; then
    echo "The $HOST_CHAIN chain is missing or changed." >&2; ok=1
  fi
  if has_ipv6; then
    is_first ip6tables DOCKER-USER -i "$BRIDGE" -j DROP || { echo "IPv6 forwarding from $BRIDGE is not blocked." >&2; ok=1; }
    is_first ip6tables INPUT -j "$HOST_CHAIN" || { echo "IPv6 to the host is not blocked." >&2; ok=1; }
    diff <(expected_host_chain) <(ip6tables -w -S "$HOST_CHAIN" 2>/dev/null) >/dev/null || { echo "The IPv6 $HOST_CHAIN chain is missing or changed." >&2; ok=1; }
  fi
  return $ok
}

if [[ ${1:-} == --verify ]]; then
  verify && echo "Egress filter verified."
  exit
fi

# Docker uses an existing DOCKER-USER chain and keeps its rules, so it may be created first.
iptables -w -N DOCKER-USER 2>/dev/null || true

# Replaces a whole chain in one transaction.
replace_chain() { # <iptables-restore command> <chain> <function printing it>
  {
    echo "*filter"
    echo ":$2 - [0:0]"
    "$3" | grep -- '^-A'
    echo "COMMIT"
  } | "$1" -w --noflush
}
replace_chain iptables-restore "$CHAIN" expected_chain
replace_chain iptables-restore "$HOST_CHAIN" expected_host_chain

# Forwarded traffic leaving the scan network.
ensure_first iptables DOCKER-USER -i "$BRIDGE" -j "$CHAIN"
ensure_first iptables INPUT -j "$HOST_CHAIN"
# Rule of earlier versions of this script.
iptables -w -D INPUT -i "$BRIDGE" -m conntrack --ctstate NEW -j DROP 2>/dev/null || true

# The scan network has no IPv6. If Docker ever gives it IPv6, drop it until rules exist.
if has_ipv6; then
  ip6tables -w -N DOCKER-USER 2>/dev/null || true
  ensure_first ip6tables DOCKER-USER -i "$BRIDGE" -j DROP
  ensure_first ip6tables FORWARD -i "$BRIDGE" -j DROP
  replace_chain ip6tables-restore "$HOST_CHAIN" expected_host_chain
  ensure_first ip6tables INPUT -j "$HOST_CHAIN"
fi

verify
echo "Egress filter active on $BRIDGE."
