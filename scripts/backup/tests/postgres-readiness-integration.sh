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
CREATE ROLE arsnova_publisher_app LOGIN NOINHERIT;
CREATE TABLE public."QuizRunControl" (id int PRIMARY KEY, enabled boolean, replicas text[], "clusterIdentity" text);
CREATE TABLE public."PublisherProfile" ("activeSlot" boolean);
ALTER TABLE public."PublisherProfile" ENABLE ROW LEVEL SECURITY;
CREATE TABLE public."Session" (id integer);
INSERT INTO public."Session" VALUES (1);
ALTER TABLE public."Session" ENABLE ROW LEVEL SECURITY;
CREATE POLICY publisher_room ON public."Session" TO arsnova_publisher_app USING (false);
SQL
backup_dir="$(cd "$(dirname "$0")/.." && pwd)"
# Use the original setup through the definition of arsnova_run_contract().
{ sed '/^CREATE FUNCTION public.arsnova_publisher_maintenance()/,$d' "$backup_dir/../deploy/publisher-runs.sql"
  echo 'COMMIT;'
} | docker exec -i "$CONTAINER_NAME" psql -X -U postgres -d readiness_test -v ON_ERROR_STOP=1
source_identity="$(docker exec "$CONTAINER_NAME" psql -X -qAt -U postgres -d readiness_test \
  -c 'SELECT "clusterIdentity" FROM public."QuizRunControl" WHERE id=1')"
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

# Rehearse the separate manual step on the isolated replacement database.
# Use the production grants and both connection/launch predicates.
target_admin() {
  docker exec -i "$CONTAINER_NAME" psql -X -qAt -U postgres -d arsnova_restore_check -v ON_ERROR_STOP=1 "$@"
}
target_admin <<'SQL'
ALTER ROLE arsnova_publisher_app LOGIN;
GRANT USAGE ON SCHEMA public TO arsnova_publisher_app;
GRANT SELECT ON public."PublisherProfile", public."Session", public."QuizRunControl" TO arsnova_publisher_app;
GRANT UPDATE(id) ON public."QuizRunControl" TO arsnova_publisher_app;
UPDATE public."QuizRunControl" SET enabled=false WHERE id=1;
SQL
target_identity="$(target_admin -c "SELECT system_identifier::text || ':' || d.oid::text FROM pg_control_system(), pg_database d WHERE d.datname=current_database()")"
[[ -n "$source_identity" && -n "$target_identity" && "$target_identity" != "$source_identity" ]]
rebind() {
  target_admin -v source_identity="$1" -v target_identity="$2" -f - < "$backup_dir/rebind-publisher.sql"
}
check_replica() {
  local actual
  actual="$(docker exec -i -e PGAPPNAME="arsnova-publisher-v1:$1" "$CONTAINER_NAME" \
    psql -X -qAt -U arsnova_publisher_app -d arsnova_restore_check -v ON_ERROR_STOP=1 <<'SQL'
SELECT current_user='arsnova_publisher_app' AND session_user=current_user
   AND row_security_active('public."Session"'::regclass)
   AND row_security_active('public."PublisherProfile"'::regclass)
   AND public.arsnova_publisher_ready(),
   public.arsnova_run_contract(), enabled,
   has_column_privilege('public."QuizRunControl"', 'enabled', 'UPDATE'),
   has_column_privilege('public."QuizRunControl"', 'clusterIdentity', 'UPDATE')
FROM public."QuizRunControl" WHERE id=1;
SQL
)"
  [[ "$actual" == "$2|0|f|f|f" ]]
}
check_replica 1 f
check_replica 2 f
if rebind '0:0' "$target_identity" 2>/dev/null || rebind "$source_identity" '0:0' 2>/dev/null; then
  echo "Unerwartete Neubindung trotz falscher Identität." >&2
  exit 1
fi
target_admin -c 'UPDATE public."QuizRunControl" SET enabled=true WHERE id=1'
if rebind "$source_identity" "$target_identity" 2>/dev/null; then
  echo "Unerwartete Neubindung bei offener Startsperre." >&2
  exit 1
fi
target_admin -c 'UPDATE public."QuizRunControl" SET enabled=false WHERE id=1'
check_replica 1 f
rebind "$source_identity" "$target_identity"
check_replica 1 t
check_replica 2 t
check_replica 3 f
echo "Restore geprüft. Beide Replikate sind bereit, Buchstarts bleiben gesperrt."
