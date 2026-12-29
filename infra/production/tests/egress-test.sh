#!/usr/bin/env bash
# Tests egress-firewall.sh, check-egress.sh and deploy.sh with a real Docker and real iptables,
# inside a throw-away privileged container with its own network namespace. The rules of the
# computer it runs on are not touched. Needs Docker; used by CI. Takes about a minute.
set -euo pipefail
cd "$(dirname "$0")/.."
name=kt-egress-test-$$
export MSYS_NO_PATHCONV=1  # Git Bash on Windows: leave container paths alone
work=$(mktemp -d)
cleanup() { docker rm -fv "$name" >/dev/null 2>&1 || true; rm -rf "$work"; }
trap cleanup EXIT

cp egress-firewall.sh check-egress.sh deploy.sh tests/egress-inside.sh "$work/"
{
  cat <<'YAML'
name: keep-track
x-python: &python
  image: keep-track-test/python
  restart: unless-stopped
  init: true
x-api: &api
  command: [python, -c, "import http.server as h; H=type('H',(h.BaseHTTPRequestHandler,),{'do_GET':lambda s:(s.send_response(200),s.end_headers())}); h.HTTPServer(('',8000),H).serve_forever()"]
x-node: &node
  image: keep-track-test/node
  restart: unless-stopped
  init: true
  command: [node, -e, "require('http').createServer((q,r)=>r.end('ok')).listen(3000)"]
services:
  postgres: { <<: *python, command: [sleep, infinity], networks: [web] }
  redis: { <<: *python, command: [sleep, infinity], networks: [web] }
  redis-assessment: { <<: *python, command: [python, -m, http.server, "6379"], networks: [assessment] }
  seaweedfs: { <<: *python, command: [sleep, infinity], networks: [assessment] }
  migrate: { image: keep-track-test/python, command: ["true"], profiles: [migrate], networks: [web] }
  web: { <<: *node, networks: [edge, web, assessment] }
  web-worker: { <<: *node, networks: [web, assessment] }
  assessment-api: { <<: [*python, *api], networks: [assessment, scan] }
  assessment-worker: { <<: *python, command: [sleep, infinity], networks: [assessment, scan] }
YAML
  sed -n '/^networks:/,/^volumes:/p' compose.yml | sed '$d'  # the real networks
} > "$work/compose.yml"

for image in python:3.12-slim-bookworm node:22-bookworm-slim; do
  docker image inspect "$image" >/dev/null 2>&1 || docker pull -q "$image"
  docker tag "$image" "keep-track-test/${image%%:*}"
done
docker save keep-track-test/python keep-track-test/node > "$work/images.tar"
docker rmi keep-track-test/python keep-track-test/node >/dev/null

# Built once, then cached: the packages the scripts find on Ubuntu.
docker build -q -t keep-track-egress-test - >/dev/null <<'DOCKERFILE'
FROM docker:29-dind
RUN apk add -q --no-cache bash iproute2 coreutils diffutils grep util-linux && mkdir -p /work && touch /egress-test-container
DOCKERFILE
docker run -d --privileged --name "$name" --entrypoint sleep keep-track-egress-test 900 >/dev/null
tar -C "$work" -cf - . | docker exec -i "$name" sh -c 'tar -C /work -xf - && mv /work/images.tar /images.tar && chmod +x /work/*.sh'
docker exec "$name" /work/egress-inside.sh
