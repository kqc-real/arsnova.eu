#!/usr/bin/env bash

set -euo pipefail

command -v docker >/dev/null 2>&1 || {
  echo "Docker fehlt für den PostgreSQL-Bereitschaftstest." >&2
  exit 1
}

CONTAINER_NAME="arsnova-postgres-readiness-test-$$"

cleanup() {
  docker rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker run -d --rm \
  --name "$CONTAINER_NAME" \
  --network none \
  --user 70:70 \
  --read-only \
  --cap-drop ALL \
  --security-opt no-new-privileges:true \
  --pids-limit 128 \
  --memory 2g \
  --cpus 1 \
  --tmpfs /var/lib/postgresql/data:rw,noexec,nosuid,nodev,size=1g,uid=70,gid=70,mode=0700 \
  --tmpfs /var/run/postgresql:rw,noexec,nosuid,nodev,size=16m,uid=70,gid=70,mode=0755 \
  --tmpfs /tmp:rw,noexec,nosuid,nodev,size=64m,uid=70,gid=70,mode=1777 \
  -e POSTGRES_HOST_AUTH_METHOD=trust \
  postgres:16-alpine >/dev/null

ready=false
for _ in {1..60}; do
  if docker exec "$CONTAINER_NAME" sh -eu -c \
    'test "$(cat /proc/1/comm)" = postgres && pg_isready -U postgres >/dev/null'; then
    ready=true
    break
  fi
  sleep 1
done

[[ "$ready" == "true" ]] || {
  docker logs "$CONTAINER_NAME" >&2
  echo "Der finale PostgreSQL-Prozess wurde nicht rechtzeitig bereit." >&2
  exit 1
}

docker exec "$CONTAINER_NAME" createdb -U postgres readiness_test

# Model the isolated restore from a --no-acl dump. Policies still name their role.
docker exec -i "$CONTAINER_NAME" psql -X -U postgres -d readiness_test -v ON_ERROR_STOP=1 <<'SQL'
CREATE ROLE arsnova_publisher_app LOGIN;
CREATE TABLE public."Session" (id integer);
INSERT INTO public."Session" VALUES (1);
ALTER TABLE public."Session" ENABLE ROW LEVEL SECURITY;
CREATE POLICY publisher_room ON public."Session" TO arsnova_publisher_app USING (false);
SQL
docker exec "$CONTAINER_NAME" pg_dump -U postgres --format=custom --no-owner --no-acl \
  --file=/tmp/with-policy.dump readiness_test
docker exec "$CONTAINER_NAME" dropdb -U postgres readiness_test
docker exec "$CONTAINER_NAME" dropuser -U postgres arsnova_publisher_app
docker exec "$CONTAINER_NAME" createdb -U postgres arsnova_restore_check
restore_script="$(dirname "$0")/../arsnova-restore-check.sh"
# Use the exact placeholder role definition from the installed script's source.
role_sql="$(grep '^CREATE ROLE arsnova_publisher_app ' "$restore_script")"
[[ -n "$role_sql" ]]
docker exec "$CONTAINER_NAME" psql -X -U postgres -d arsnova_restore_check -v ON_ERROR_STOP=1 -c "$role_sql"
docker exec "$CONTAINER_NAME" pg_restore -U postgres -d arsnova_restore_check \
  --exit-on-error --no-owner --no-privileges /tmp/with-policy.dump
docker exec -i "$CONTAINER_NAME" psql -X -U postgres -d arsnova_restore_check -v ON_ERROR_STOP=1 <<'SQL'
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='arsnova_publisher_app'
      AND NOT (rolcanlogin OR rolinherit OR rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls))
    OR NOT EXISTS (SELECT FROM pg_policies WHERE schemaname='public' AND tablename='Session'
      AND policyname='publisher_room' AND roles=ARRAY['arsnova_publisher_app']::name[])
    OR (SELECT count(*) FROM public."Session") <> 1
  THEN RAISE EXCEPTION 'Isolated publisher restore failed'; END IF;
END $$;
SQL
