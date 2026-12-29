#!/usr/bin/env bash
# Einmalige Testinstanz. Niemals Produktions-Compose, Daten oder Konfiguration laden.
set -Eeuo pipefail
umask 077
[[ "$PWD" == /home/deploy/arsnova-staging-916-3104 && "$(pwd -P)" == "$PWD" && "$(uname -m)" == x86_64 ]]
[[ ! -e .private && ! -e .env ]]
input=$(cat)
[[ "$input" =~ ^[a-zA-Z0-9_-]+$ ]]
exec </dev/null
mkdir -m 700 .private .private/tls
exec 8>.private/setup.lock
flock -n 8
exec 2>.private/diagnosis
stage=Vorbereitung
diagnosis() {
  printf 'Testaufbau angehalten: %s, Zeile %s\n' "$stage" "$1" >&7
  grep -Eo 'permission denied|no such image|No such image|unhealthy|unknown flag|Cannot connect to the Docker daemon|port is already allocated|no matching manifest|role does not exist|not found|Testprofil oder Rollenprüfung fehlgeschlagen|healthcheck|connection refused|read-only file system|P[0-9]{4}' .private/diagnosis | sort -u | head -8 >&7 || true
}
exec 7>&1
trap 'diagnosis "$LINENO"' ERR
app=ghcr.io/kqc-real/arsnova.eu@sha256:4902edca0dc84db237ce6242da07295a6341e1b9f8000ce0ff55d5d4c4976aa0
original=ghcr.io/kqc-real/arsnova.eu@sha256:5549b44852e109fa7ebce1fb7595523e19c0932e4f24daeaf6322ec4f0e72fa4
spacy=ghcr.io/kqc-real/arsnova.eu@sha256:ff3ebf7a9c854979a32de22139574478b89ec38e9bc9b004cd0d5b467814362e
encoder=ghcr.io/kqc-real/arsnova.eu@sha256:1f1d7823cd09df35ef1076f032a7283c211a5f8f1367f93c43ade0f0e4896937
bridge=staging-916-3104:bridge
image_id() { docker image inspect --format '{{.Id}}' "$1"; }
verify_image() {
  local ref=$1 expected=$2 actual
  actual=$(image_id "$ref")
  [[ "$actual" =~ ^sha256:[0-9a-f]{64}$ ]]
  printf 'Docker-ID %s, CI-Konfiguration %s\n' "$actual" "$expected"
  [[ "$(docker image inspect --format '{{.Os}}/{{.Architecture}}' "$ref")" == linux/amd64 ]]
  if [[ "$actual" != "$expected" ]]; then
    docker image save "$ref" | python3 scripts/ci/click-preview/verify.py "${expected#sha256:}"
    [[ "$(image_id "$ref")" == "$actual" ]]
  fi
}
verify_image "$bridge" sha256:1bb5accc34fb296d47f513f724445cdb2bcca0e4be3fe9a7a008656578d8bf58
[[ "$(image_id "$original")" == "$(docker inspect --format '{{.Image}}' arsnova-v3-app)" ]]
for ref in "$app" "$spacy" "$encoder" nginx:1.28-alpine redis:7.4-alpine postgres:16-alpine; do
  docker image inspect "$ref" >/dev/null 2>/dev/null || docker pull --platform linux/amd64 "$ref" >/dev/null
  [[ "$(docker image inspect --format '{{.Os}}/{{.Architecture}}' "$ref")" == linux/amd64 ]]
done
verify_image "$app" sha256:be94d5724b4bd4209c0901e43f5808adba0a1038a85209f23288953fd753f855
verify_image "$spacy" sha256:4350b739b345ce7cb7238f1e6cb7721633c5011d1fb79b586469e915a31ea903
verify_image "$encoder" sha256:95c85f0dcf51462e093d2fa48aafa2733a55434d92e6f7338ca4531b19ca6590
echo 'OK native AMD64-Referenzen und lokales Original'
openssl req -x509 -newkey rsa:2048 -nodes -days 7 -subj '/CN=arsnova.click/O=Isolated preview 916' \
  -addext 'subjectAltName=DNS:arsnova.click' -keyout .private/tls/privkey.pem -out .private/tls/fullchain.pem
printf 'Testzertifikat SHA256 '
openssl x509 -in .private/tls/fullchain.pem -outform DER | sha256sum | cut -d' ' -f1
random() { openssl rand -hex 32; }
dbpw=$(random)
rolepw=$(random)
owner="postgresql://arsnova_staging:$dbpw@postgres:5432/arsnova_staging"
runtime="postgresql://arsnova_publisher_app:$rolepw@postgres:5432/arsnova_staging"
cat > .private/env <<EOF
STAGING_SPACY_IMAGE=$spacy
STAGING_ENCODER_IMAGE=$encoder
STAGING_PUBLIC_URL=https://arsnova.click
STAGING_BIND_ADDRESS=127.0.0.1
STAGING_HTTPS_PORT=18916
STAGING_ADMIN=$(random)
CREATE_GATE=$(random)
STAGE_REDIS=$(random)
STAGING_POSTGRES_PASSWORD=$dbpw
STAGING_JWT_SECRET=$(random)
STAGING_YJS_SHARE_TOKEN_SECRET=$(random)
STAGING_CAPABILITY_ENVELOPE_KEY_BASE64=$(openssl rand -base64 32)
STAGING_TLS_DIR=$PWD/.private/tls
EOF
# Keine externen Mounts, kein Zugriff auf den Video-Bestand.
sed -i '\|../arsnova-videos:|d' docker-compose.staging.yml
sed -i '/listen 8443 ssl;/a\        server_name arsnova.click;\n        if ($host != arsnova.click) { return 421; }\n        add_header X-Arsnova-Preview "private-916-3104a43b" always;' deploy/staging/nginx/nginx.conf
# Nur die Skripte und Readiness-Prüfungen müssen im Container lesbar sein.
chmod 755 deploy deploy/staging deploy/staging/nginx
chmod 644 deploy/staging/*.mjs deploy/text-analysis-readiness.mjs deploy/staging/nginx/*
project=arsnova-staging-916-3104
export RUN_URL=$owner RUNS=false STAGING_IMAGE=$original
dc() {
  docker compose -p "$project" --env-file .private/env -f docker-compose.staging.yml \
    -f docker-compose.staging.text-analysis.yml -f scripts/ci/click-preview/preview.yml "$@"
}
dc config --format json | python3 -c '
import sys,json,os
d=json.load(sys.stdin)
assert d["name"]=="arsnova-staging-916-3104" and d["networks"]["default"]["internal"]
for n,s in d["services"].items():
 assert "container_name" not in s and not s.get("privileged")
 for v in s.get("volumes",[]):
  if v["type"]=="bind": assert os.path.realpath(v["source"]).startswith(os.getcwd()+"/") and v["read_only"]
 if n=="nginx":
  p,=s["ports"]
  assert p["host_ip"]=="127.0.0.1" and str(p["published"])=="18916"
 else: assert not s.get("ports")
for v in d["volumes"].values(): assert not v.get("external") and v["name"].startswith(d["name"]+"_")'
dc up -d --wait --wait-timeout 180 --pull never postgres redis qa-summary-redis spacy encoder >/dev/null
db=$(dc ps -q postgres)
[[ -n "$db" && "$(docker inspect --format '{{index .Config.Labels "com.docker.compose.project"}}' "$db")" == "$project" ]]
sql() { docker exec -i "$db" psql -X -qAt -v ON_ERROR_STOP=1 -U arsnova_staging -d arsnova_staging; }
[[ "$(sql <<<"SELECT current_database(),count(*) FROM pg_tables WHERE schemaname='public'")" == 'arsnova_staging|0' ]]
stage=Erstmigration
migrate() { dc run --rm -T --no-deps --pull never migrate >/dev/null; }
boot() {
  dc up -d --no-deps --wait --wait-timeout 180 --pull never pdf-worker yjs-relay >/dev/null
  dc up -d --no-deps --wait --wait-timeout 180 --pull never app-a app-b >/dev/null
  for s in app-a app-b pdf-worker yjs-relay; do
    [[ "$(docker inspect --format '{{.Image}}' "$(dc ps -q "$s")")" == "$(image_id "$STAGING_IMAGE")" ]]
  done
  echo "OK $stage · 2 Apps, Relay, PDF · $(image_id "$STAGING_IMAGE")"
}
stop_apps() { dc stop app-a app-b yjs-relay pdf-worker >/dev/null; }
seed() {
  docker exec -i "$(dc ps -q app-a)" node --input-type=module -e "$(cat scripts/ci/click-preview/seed.mjs)" "$1"
}
migrate
boot
printf '%s' "$input" | seed initial
unset input
stop_apps
stage=Zwischenfassung
STAGING_IMAGE=$bridge
migrate
[[ "$(sql <<<'SELECT count(*) FROM "PublisherAccount"')" == 9 && "$(sql <<<'SELECT count(*) FROM "QuizRunControl"')" == 0 ]]
printf "CREATE ROLE arsnova_publisher_app LOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT PASSWORD '%s';\n" "$rolepw" | sql
sql < scripts/deploy/publisher-runs.sql >/dev/null
RUN_URL=$runtime
RUNS=true
boot
seed v1
stop_apps
stage=Kandidat
STAGING_IMAGE=$app
boot
seed activate
seed restore
stop_apps
stage=Rueckweg
STAGING_IMAGE=$bridge
boot
seed v1
stop_apps
stage=Original
STAGING_IMAGE=$original
RUN_URL=$owner
RUNS=false
boot
[[ "$(sql <<<'SELECT count(*) FROM "PublisherAccount"')" == 9 ]]
stop_apps
stage=Zwischenfassung
STAGING_IMAGE=$bridge
RUN_URL=$runtime
RUNS=true
boot
seed v1
stop_apps
stage=Testbetrieb
STAGING_IMAGE=$app
boot
seed activate
[[ "$(sql <<<'SELECT public.arsnova_publisher_ready()' )" == f ]]
[[ "$(sql <<'SQL'
SELECT count(*) FROM "QuizRunControl" c
WHERE c.id=1 AND NOT c.enabled AND NOT has_column_privilege('arsnova_publisher_app','"QuizRunControl"','enabled','UPDATE')
AND (SELECT array_agg(DISTINCT application_name ORDER BY application_name) FROM pg_stat_activity
WHERE datname=current_database() AND usename='arsnova_publisher_app')=c.replicas;
SQL
)" == 1 ]]
sql <<<'UPDATE "QuizRunControl" SET enabled=true WHERE id=1 AND NOT enabled;'
seed ready
printf 'STAGING_IMAGE=%s\nRUN_URL=%s\nRUNS=true\n' "$app" "$runtime" >>.private/env
dc up -d --no-deps --wait --wait-timeout 60 --pull never nginx >/dev/null
dc exec -T nginx sh /etc/nginx/staging/switch.sh dual >/dev/null
[[ "$(dc port nginx 8443)" == 127.0.0.1:18916 ]]
curl --noproxy '*' --cacert .private/tls/fullchain.pem --connect-to arsnova.click:443:127.0.0.1:18916 \
  -fsS --max-time 12 https://arsnova.click/trpc/health.check | grep -q '"redis":"ok"'
[[ "$(docker inspect --format '{{.Image}}' arsnova-v3-app)" == "$(image_id "$original")" ]]
echo 'OK Loopback 18916 · HTTPS, WebSocket, Redis, Postgres, PDF, spaCy · öffentlicher App-Stand erhalten'
