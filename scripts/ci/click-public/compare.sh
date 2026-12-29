#!/usr/bin/env bash
# Lesende Nachprüfung für #916. Ausschließlich arsnova.click.
# Nur Statuswerte melden. Keine Konfiguration, Logins oder Sitzungsdaten ausgeben.
set -euo pipefail
export GIT_NO_LAZY_FETCH=1 GIT_ALLOW_PROTOCOL=file
cd /home/deploy/arsnova.eu
expected_sha=5751a4a4acbae158e14b08d97c9c10a13ae8abfe
expected_image=ghcr.io/kqc-real/arsnova.eu@sha256:5549b44852e109fa7ebce1fb7595523e19c0932e4f24daeaf6322ec4f0e72fa4
expected_spacy=ghcr.io/kqc-real/arsnova.eu@sha256:2cac004b1d5dbda5db2ec906f6e6281e9322541acda48b84dfb8c2e86685fa28
expected_encoder=ghcr.io/kqc-real/arsnova.eu@sha256:1119adc8d22f0fb8c78b7f537d8075afad9181794754092192b72ad27b480d1e
[[ "$(uname -m)" == x86_64 && "$(git rev-parse HEAD)" == "$expected_sha" ]]
git diff --quiet HEAD -- scripts/deploy scripts/prod-replicas.sh
# shellcheck disable=SC1091
source scripts/deploy/lib-operation-lock.sh
lock_operation "$PWD"
# shellcheck disable=SC1091
source scripts/deploy/lib-deploy-state.sh
release_image='' release_sha='' release_spacy='' release_encoder=''
read_snapshot "$PWD/.deploy-state/current.state" release_image release_sha release_spacy release_encoder
[[ "$release_sha" == "$expected_sha" && "$(git rev-parse HEAD)" == "$expected_sha" ]]
[[ "$release_image" == "$expected_image" && "$release_spacy" == "$expected_spacy" && "$release_encoder" == "$expected_encoder" ]]
echo "AMD64 · Release $release_sha · CI 52292611967 Versuch 1 · alle drei Referenzen bestätigt"
mode=$(bash scripts/prod-replicas.sh mode </dev/null)
apps=(app app-b)
case "$mode" in
  dual) ;;
  triple) apps+=(app-c) ;;
  *) exit 1 ;;
esac
echo "Topologie $mode"
live() {
  local name=$1 ref=$2 id
  id=$(docker image inspect --format '{{.Id}}' "$ref")
  [[ "$(docker image inspect --format '{{.Os}}/{{.Architecture}}' "$ref")" == linux/amd64 ]]
  [[ "$(docker inspect --format '{{.State.Running}} {{.Config.Image}} {{.Image}}' "arsnova-v3-$name")" == "true $ref $id" ]]
  echo "$name · Image und Architektur bestätigt"
}
for app in "${apps[@]}"; do live "$app" "$expected_image"; done
live pdf-worker "$expected_image"
live yjs-relay "$expected_image"
live spacy "$expected_spacy"
live wordcloud-encoder "$expected_encoder"
bash scripts/prod-replicas.sh check </dev/null >/dev/null
echo 'Replikaprüfung erfolgreich'
for snapshot in a39e59359979b59213c198cb9e388480713196f6 fcaa7efb96a5c9989891263edeeab0325dc17633; do
  if git cat-file -e "$snapshot^{commit}" 2>/dev/null; then
    echo "Video-Snapshot $snapshot lokal"
  else
    echo "Video-Snapshot $snapshot fehlt lokal"
  fi
done
for app in "${apps[@]}"; do
  docker exec -i "arsnova-v3-$app" node --input-type=module - <<'NODE'
import pg from 'pg';
import { isDeepStrictEqual } from 'node:util';
const profile = {
  schemaVersion: 1,
  version: 1,
  domain: 'arsnova.click',
  branding: { name: 'Westermann (Test)', logoKey: 'westermann', primaryColor: '#2255aa' },
  locales: ['de'],
  creation: 'EDITORIAL',
  modes: ['LIVE'],
  startProtection: 'PASSWORD',
  reveal: 'HOST',
  features: { editorialAccess: true, peerInstruction: true },
  results: { retention: 'NONE', laterExport: false },
  resumeAfterClose: { teacher: false, participant: false },
  templateExport: 'ACCOUNT',
  integrations: {},
};

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });
try {
  const env = process.env;
  if (!env.DATABASE_URL || process.arch !== 'x64' || env.NODE_ENV !== 'production' ||
      env.PUBLIC_FRONTEND_URL?.split(',')[0] !== 'https://arsnova.click') throw Error();
  await client.connect();
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  await client.query("SET LOCAL statement_timeout = '4s'");
  await client.query('SET LOCAL row_security=off');
  const current = await client.query('SELECT version, configuration FROM "PublisherProfile" WHERE "activeSlot" IS TRUE');
  const result = await client.query(`
    SELECT
      EXISTS(SELECT FROM "Session" WHERE status <> 'FINISHED') AS active_classes,
      EXISTS(SELECT FROM "Session" WHERE "quizRunContract"<>0) OR EXISTS(SELECT FROM "QuizRun") AS protected_records,
      EXISTS(SELECT FROM "QuizRunControl" WHERE id=1) AS control_present,
      EXISTS(SELECT FROM "QuizRunControl" WHERE id=1 AND enabled) AS starts_enabled,
      EXISTS(SELECT FROM pg_roles WHERE rolname='arsnova_publisher_app') AS role_present,
      EXISTS(SELECT FROM "PublisherProfile" WHERE version=2) AS version_2_used,
      to_regclass('public."PublisherQuiz"') IS NOT NULL AS editorial_tables
  `);
  await client.query('COMMIT');
  const exact = current.rowCount===1 && current.rows[0].version===1 &&
    isDeepStrictEqual(current.rows[0].configuration,profile);
  console.log('arsnova.click', JSON.stringify({ ...result.rows[0], expected_profile_1: exact,
    runtime_enabled: env.PUBLISHER_RUNS_ENABLED==='true' }));
  const s = result.rows[0];
  if (!exact || s.active_classes || s.protected_records || s.starts_enabled || s.role_present ||
      s.version_2_used || env.PUBLISHER_RUNS_ENABLED==='true') process.exitCode = 1;
} catch {
  console.error('Instanz- oder Datenbankprüfung unvollständig');
  process.exitCode = 1;
} finally {
  await client.end();
}
NODE
done
echo 'AMD64 · Bestandsabgleich beendet'

# Nur Namen der getrennten Docker-Ressourcen vergleichen. Keine Umgebungswerte ausgeben.
project=arsnova-staging-916-3104
service() {
  local id
  id=$(docker ps -q --filter "label=com.docker.compose.project=$project" --filter "label=com.docker.compose.service=$1")
  [[ "$id" =~ ^[0-9a-f]{12,64}$ ]] || return 1
  printf '%s' "$id"
}
for kind in postgres redis; do
  id=$(service "$kind")
  python3 - "$id" "arsnova-v3-$kind" <<'PY'
import json,subprocess,sys
def inspect(cid,field):
    return json.loads(subprocess.check_output(['docker','inspect','--format','{{json .'+field+'}}',cid]))
def state(cid):
    volumes={v['Source'] for v in inspect(cid,'Mounts') if v['Type']=='volume'}
    nets={n['NetworkID'] for n in inspect(cid,'NetworkSettings.Networks').values() if n['NetworkID']}
    return volumes,nets
a,b=map(state,sys.argv[1:])
assert all(x and y and x.isdisjoint(y) for x,y in zip(a,b))
PY
  echo "GETRENNT $kind · verschiedene Volumes und Docker-Netzwerke"
done
test "$(docker port "$(service nginx)" 8443/tcp)" = 127.0.0.1:18916
for kind in app-a app-b pdf-worker yjs-relay; do
  id=$(service "$kind")
  [[ "$(docker inspect --format '{{.State.Health.Status}} {{.Config.Image}}' "$id")" == 'healthy ghcr.io/kqc-real/arsnova.eu@sha256:4902edca0dc84db237ce6242da07295a6341e1b9f8000ce0ff55d5d4c4976aa0' ]]
done
echo 'GETRENNT Kandidat gesund · 2 Apps, PDF, Relay, Vorschau nur auf Loopback'
checks=$(docker exec -i "$(service postgres)" psql -X -qAt -v ON_ERROR_STOP=1 -U arsnova_staging -d arsnova_staging <<'SQL'
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='5s';
SELECT
  EXISTS(SELECT FROM "PublisherProfile" WHERE "activeSlot" IS TRUE AND version=2),
  EXISTS(SELECT FROM "PublisherWorkspace" WHERE active AND name='Westermann'),
  EXISTS(SELECT FROM "QuizRunControl" WHERE enabled AND id=1),
  NOT EXISTS(SELECT FROM "PublisherQuiz" q JOIN "PublisherWorkspace" w ON q."workspaceId"=w.id WHERE w.name='Beispielverlag (Test)' AND q."linkEnabled"),
  count(*)>=2,
  bool_and(r."endedAt" IS NOT NULL AND s.status='FINISHED')
FROM "QuizRun" r JOIN "Session" s ON s.id=r."sessionId"
JOIN "PublisherWorkspace" w ON w.id::text=r."publisherBinding"->>'workspaceId'
WHERE w.name='Beispielverlag (Test)' AND r.origin='PUBLISHER';
COMMIT;
SQL
)
[[ "$checks" == 't|t|t|t|t|t' ]]
echo 'GETRENNT Profil 2 und Westermann aktiv, alle Probe-Klassen beendet, alle Buchlinks des Beispielverlags gesperrt'
