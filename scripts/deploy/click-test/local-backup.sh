#!/usr/bin/env bash
# Einmalige lokale Rückfallsicherung, kein Ersatz für Offsite-Backups.
set -euo pipefail
umask 077
export PATH=/usr/bin:/bin
export DOCKER_HOST=unix:///var/run/docker.sock
unset DOCKER_CONTEXT RESTIC_PASSWORD RESTIC_PASSWORD_COMMAND RESTIC_REPOSITORY_FILE
stage=host
container=''
exec 3>&1
exec >/dev/null 2>&1
cleanup() {
  result=$?
  if [[ "$container" =~ ^[0-9a-f]{64}$ ]]; then docker rm -f "$container" || true; fi
  if [[ "$result" != 0 ]]; then echo "STOP: $stage" >&3; fi
}
trap cleanup EXIT
[[ "$(id -un)" == deploy && "$HOME" == /home/deploy && "$(uname -m)" == x86_64 ]]
[[ "$(df -Pk /home | awk 'END {print $4}')" -gt 15728640 ]]
cd "$HOME/arsnova.eu"
base="$HOME/arsnova-staging-916-3104/.private"
exec 9<"$base/edge.lock"
flock -n 9
state="$base/test-31c47ca80e065731f241c873cb3cb866e9748e41"
test "$(readlink "$base/public-916")" = "$state"
test "$(cat .arsnova-prod-operation.lock/amd64-public-test-916)" = "$state"
sha256sum --status -c "$state/original.sha256"
test "$(docker inspect -f '{{.State.Running}}' arsnova-v3-app)" = false
test "$(docker inspect -f '{{.State.Running}}' arsnova-v3-app-b)" = false
live=$(docker ps -q --no-trunc --filter label=com.docker.compose.project=arsnova-staging-916-3104 --filter label=com.docker.compose.service=postgres)
original=$(docker inspect -f '{{.Id}}' arsnova-v3-postgres)
[[ "$live" =~ ^[0-9a-f]{64}$ && "$original" =~ ^[0-9a-f]{64}$ && "$live" != "$original" ]]
root="$HOME/.arsnova-click-recovery"
keys="$HOME/.arsnova-click-recovery-keys"
for d in "$root" "$keys"; do
  if [[ ! -e "$d" ]]; then mkdir -m 700 "$d"; fi
  [[ "$(stat -c '%U:%a' "$d")" == deploy:700 && ! -L "$d" && -d "$d" ]]
done
for scope in original profile2; do
  stage="$scope-init"
  if [[ -s "$root/$scope.restore-ok" ]]; then echo "CHECK $scope already restored" >&3; continue; fi
  db="$original"
  config="$HOME/arsnova.eu/.env.production"
  if [[ "$scope" == profile2 ]]; then db="$live"; config="$base/env"; fi
  test -s "$config"
  test "$(docker inspect -f '{{.State.Health.Status}}' "$db")" = healthy
  export RESTIC_REPOSITORY="$root/$scope"
  export RESTIC_PASSWORD_FILE="$keys/$scope"
  if [[ ! -e "$RESTIC_REPOSITORY" ]]; then
    ( set -C; openssl rand -hex 48 > "$RESTIC_PASSWORD_FILE" )
    restic --no-cache init
  fi
  test "$(stat -c '%U:%a' "$RESTIC_PASSWORD_FILE")" = deploy:600
  test ! -L "$RESTIC_PASSWORD_FILE"
  test ! -L "$RESTIC_REPOSITORY"
  stage="$scope-config"
  restic --no-cache backup --tag release924 --tag configuration --host arsnova-click-"$scope" --stdin --stdin-filename config.env < "$config"
  restic --no-cache dump latest /config.env | cmp -s - "$config"
  stage="$scope-dump"
  docker exec "$db" sh -ec 'exec pg_dump --format=custom --compress=9 --no-owner --no-acl --exclude-table-data=public.learning_objective_job --username="$POSTGRES_USER" --dbname="$POSTGRES_DB"' |
    restic --no-cache backup --tag release924 --tag postgres --host arsnova-click-"$scope" --stdin --stdin-filename postgres.dump
  restic --no-cache check --read-data
  stage="$scope-restore-start"
  container=$(docker run --pull never -d --rm --network none --user 70:70 \
    --read-only --cap-drop ALL --security-opt no-new-privileges:true \
    --pids-limit 128 --memory 2g --cpus 1 \
    --tmpfs /var/lib/postgresql/data:rw,noexec,nosuid,nodev,size=1g,uid=70,gid=70,mode=0700 \
    --tmpfs /var/run/postgresql:rw,noexec,nosuid,nodev,size=16m,uid=70,gid=70,mode=0755 \
    --tmpfs /tmp:rw,noexec,nosuid,nodev,size=64m,uid=70,gid=70,mode=1777 \
    -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16-alpine)
  [[ "$container" =~ ^[0-9a-f]{64}$ ]]
  for i in {1..60}; do
    if docker exec "$container" sh -ec 'test "$(cat /proc/1/comm)" = postgres && pg_isready -U postgres'; then break;fi
    sleep 1
  done
  stage="$scope-restore"
  docker exec "$container" psql -X -U postgres -v ON_ERROR_STOP=1 -c 'CREATE ROLE arsnova_publisher_app NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS'
  restic --no-cache dump latest /postgres.dump | docker exec -i "$container" pg_restore -U postgres -d postgres --exit-on-error --no-owner --no-privileges
  stage="$scope-verify"
  docker exec "$container" psql -X -U postgres -v ON_ERROR_STOP=1 -c 'SELECT 1 FROM "Quiz" LIMIT 0; SELECT 1 FROM "Session" LIMIT 0; SELECT 1 FROM "PublisherAccount" LIMIT 0;'
  if [[ "$scope" == profile2 ]]; then
    got=$(docker exec "$container" psql -X -U postgres -Atqc 'SELECT version FROM "PublisherProfile" WHERE "activeSlot" IS TRUE')
    test "$got" = 2
    docker exec "$container" psql -X -U postgres -v ON_ERROR_STOP=1 -c 'SELECT 1 FROM "PublisherQuiz" LIMIT 0; SELECT 1 FROM "PublisherBookLink" LIMIT 0;'
  fi
  docker rm -f "$container"
  container=''
  date -u +%FT%TZ > "$root/$scope.restore-ok"
  echo "CHECK $scope encrypted local database and configuration restored, no network" >&3
done
