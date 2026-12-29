#!/usr/bin/env bash
# Einmalige Profilersteinrichtung für den laufenden Stand aus #909.
# Kein Imagewechsel, kein Neustart und keine Änderungen an Konten oder Berechtigungen.
set -euo pipefail

cd /home/deploy/arsnova.eu
expected_sha=5751a4a4acbae158e14b08d97c9c10a13ae8abfe
[[ "$(uname -m)" == x86_64 && "$(git rev-parse HEAD)" == "$expected_sha" ]]
source scripts/deploy/lib-operation-lock.sh
lock_operation "$PWD"
source scripts/deploy/lib-deploy-state.sh
source scripts/deploy/lib-image-ref.sh
load_current_deploy_state "$PWD/.deploy-state" release_image release_sha
[[ "$release_sha" == "$expected_sha" && "$(git rev-parse HEAD)" == "$expected_sha" ]]
require_canonical_deploy_image "$release_image"
apps=(arsnova-v3-app)
case "$(bash scripts/prod-replicas.sh mode </dev/null)" in
  single) ;;
  dual) apps+=(arsnova-v3-app-b) ;;
  triple) apps+=(arsnova-v3-app-b arsnova-v3-app-c) ;;
  *) echo 'Unklarer Replikatstand. Abbruch.' >&2; exit 1 ;;
esac
printf 'arsnova.click AMD64 · Stand %s · %s · %s Apps\n' "$release_sha" "$release_image" "${#apps[@]}"

check_profile() {
  local app=$1 phase=$2
  [[ "$(docker inspect --format '{{.Config.Image}}' "$app")" == "$release_image" ]]
  printf '%s · %s\n' "$app" "$phase"
  docker exec -i "$app" node --input-type=commonjs - "$phase" <<'NODE'
const { isDeepStrictEqual: same } = require('node:util');
const { execFileSync } = require('node:child_process');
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

const phase = process.argv[2];
const origin = process.env.PUBLIC_FRONTEND_URL?.split(',')[0].trim();
if (
  process.arch !== 'x64' ||
  !['https://arsnova.click', 'https://arsnova.click/'].includes(origin) ||
  !process.env.DATABASE_URL ||
  !['check', 'activate', 'verify'].includes(phase)
) {
  console.error('Ziel oder Auftrag ungültig.');
  process.exit(2);
}
const { prisma, disconnectDatabase } = require('./apps/backend/dist/db.js');
const { activePublisherProfile } = require('./apps/backend/dist/lib/publisherProfile.js');
const { PublisherOperationSchema } = require('@arsnova/shared-types');

async function run() {
  const operation = PublisherOperationSchema.parse({ operation: 'activate', profile });
  const current = await prisma.publisherProfile.findUnique({ where: { activeSlot: true } });
  const versions = await prisma.publisherProfile.count();
  const accounts = await prisma.publisherAccount.count();
  const workspaces = await prisma.publisherWorkspace.count();
  console.log(JSON.stringify({ active: current?.version ?? null, versions, accounts, workspaces }));

  if (!same(current?.configuration, profile)) {
    if (current || versions || accounts || workspaces || phase === 'verify') {
      console.error('Abweichender Bestand. Keine Aktivierung.');
      process.exitCode = 3;
      return;
    }
    if (phase === 'check') return;
    // Einziger Schreibweg ist die vorhandene lokale Betriebskonsole.
    execFileSync(process.execPath, ['apps/backend/dist/publisherOperator.js'], {
      input: JSON.stringify(operation),
      timeout: 30000,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
  }
  const active = await activePublisherProfile(prisma);
  if (!same(active, profile)) throw new Error();
  console.log('Westermann (Test) · Revision 1 · Redaktionszugang aktiv · alle Profilfelder bestätigt');
}
run()
  .catch(() => {
    console.error('Profilauftrag fehlgeschlagen. Aktiven Stand prüfen.');
    process.exitCode = 4;
  })
  .finally(disconnectDatabase);
NODE
}

for app in "${apps[@]}"; do check_profile "$app" check; done
check_profile arsnova-v3-app activate
for app in "${apps[@]}"; do check_profile "$app" verify; done
docker exec -i arsnova-v3-app node --input-type=module - https://arsnova.click \
  --verify-instance-create-policy < scripts/verify-production-serving.mjs
