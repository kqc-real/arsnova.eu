#!/usr/bin/env bash
# Nur aus dem geschützten AMD64-Job. Keine Schlüssel auf dem Testserver ablegen.
set -euo pipefail
[[ "$ACCOUNT" == deploy && "$HOST" =~ ^[a-zA-Z0-9.:-]+$ ]]
[[ "$HOST_KEY" =~ ^[A-Za-z0-9+/]{68}$ && -n "$SSH_KEY" && "$TEST_PEOPLE" =~ ^[a-zA-Z0-9_-]+$ ]]
umask 077
dir=$(mktemp -d)
trap 'rm -f -- "$dir/key" "$dir/hosts"; rmdir -- "$dir"' EXIT
printf '%s\n' "$SSH_KEY" > "$dir/key"
unset SSH_KEY
people=$TEST_PEOPLE
unset TEST_PEOPLE
printf 'amd64-test ssh-ed25519 %s\n' "$HOST_KEY" > "$dir/hosts"
remote() {
  ssh -T -F /dev/null -o BatchMode=yes -o IdentitiesOnly=yes -i "$dir/key" \
    -o StrictHostKeyChecking=yes -o HostKeyAlias=amd64-test -o ServerAliveInterval=30 \
    -o UserKnownHostsFile="$dir/hosts" -o GlobalKnownHostsFile=/dev/null \
    -o ConnectTimeout=15 "deploy@$HOST" "$@"
}
target=/home/deploy/arsnova-staging-916-3104
remote 'set -eu; test "$(uname -m)" = x86_64; test "$(id -un)" = deploy
  test "$(git -C /home/deploy/arsnova.eu rev-parse HEAD)" = 5751a4a4acbae158e14b08d97c9c10a13ae8abfe
  test "$(docker inspect --format "{{.State.Running}} {{.Config.Image}}" arsnova-v3-app)" = "true ghcr.io/kqc-real/arsnova.eu@sha256:5549b44852e109fa7ebce1fb7595523e19c0932e4f24daeaf6322ec4f0e72fa4"
  if test -e /home/deploy/arsnova-staging-916-3104; then
    p=/home/deploy/arsnova-staging-916-3104
    test ! -L "$p" && test -f "$p/.private/diagnosis" && test ! -e "$p/.private/env" || exit 1
    test ! -e "$p.before-retry" || exit 1
    grep -Eo "no such image|No such image|Cannot connect to the Docker daemon|permission denied|not found" "$p/.private/diagnosis" | sort -u || true
  fi
  test -z "$(docker ps -aq --filter label=com.docker.compose.project=arsnova-staging-916-3104)"
  test -z "$(docker volume ls -q --filter name=arsnova-staging-916-3104)"
  test -z "$(docker network ls -q --filter name=arsnova-staging-916-3104)"
  test "$(df -Pk /home/deploy | tail -1 | tr -s " " | cut -d" " -f4)" -gt 12582912
  ! ss -H -ltn | grep -q ":18916 " || exit 1
  echo "AMD64 · eigener Testbereich frei"'
remote 'if test -e /home/deploy/arsnova-staging-916-3104; then mv -T /home/deploy/arsnova-staging-916-3104 /home/deploy/arsnova-staging-916-3104.before-retry; fi'
if ! remote 'docker image inspect --format "Vorhandene Zwischenfassung {{.Id}} {{.Architecture}}" staging-916-3104:bridge'; then
  docker save staging-916-3104:bridge | gzip -1 | remote 'docker load >/dev/null && docker image inspect --format "Übertragen {{.Id}} {{.Architecture}}" staging-916-3104:bridge'
fi
git archive HEAD docker-compose.staging.yml docker-compose.staging.text-analysis.yml deploy/staging \
  deploy/text-analysis-readiness.mjs scripts/deploy/publisher-runs.sql scripts/ci/click-preview \
  | remote "umask 077; mkdir -m 700 $target && cd $target && tar -xf -"
printf '%s' "$people" | remote "cd $target && bash scripts/ci/click-preview/prepare.sh"
