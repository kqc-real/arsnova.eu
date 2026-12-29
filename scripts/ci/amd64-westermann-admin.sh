#!/usr/bin/env bash
# Einmalige Ersteinrichtung des Arbeitsbereichs im laufenden Release aus #909.
# Nur die Betriebskonsole von App A erhält den persönlichen Auftrag über stdin.
set -euo pipefail

exec 3<&0
exec </dev/null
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

program=$(cat <<'NODE'
const { readFileSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const phase = process.argv[1];
const origin = process.env.PUBLIC_FRONTEND_URL?.split(',')[0].trim();
if (
  process.arch !== 'x64' ||
  !['https://arsnova.click', 'https://arsnova.click/'].includes(origin) ||
  !process.env.DATABASE_URL ||
  !['check', 'provision', 'verify'].includes(phase)
) {
  console.error('Ziel oder Auftrag ungültig.');
  process.exit(2);
}
const { prisma, disconnectDatabase } = require('./apps/backend/dist/db.js');
const { activePublisherProfile } = require('./apps/backend/dist/lib/publisherProfile.js');
const { PublisherOperationSchema } = require('@arsnova/shared-types');
const workspace = 'Westermann';
const username = 'kqc-real';

async function run() {
  const profile = await activePublisherProfile(prisma);
  if (profile.version !== 1 || profile.branding.name !== 'Westermann (Test)' ||
      profile.creation !== 'EDITORIAL') throw new Error();

  if (phase !== 'verify') {
    if ((await prisma.publisherAccount.count()) || (await prisma.publisherWorkspace.count())) {
      console.error('Bereits vorhandene Konten und Bereiche bleiben unverändert.');
      process.exitCode = 3;
      return;
    }
    if (phase === 'check') return;
    const input = readFileSync(0, 'utf8');
    const order = PublisherOperationSchema.parse(JSON.parse(Buffer.from(input, 'base64url')));
    if (order.operation !== 'provision' || order.username !== username ||
        order.workspace !== workspace || order.rights.role !== 'ADMIN' ||
        order.rights.grants.length) throw new Error();
    // Bereich, persönliches Konto und Mitgliedschaft zusammen über die Betriebskonsole anlegen.
    execFileSync(process.execPath, ['apps/backend/dist/publisherOperator.js'], {
      input: JSON.stringify(order),
      timeout: 30000,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
  }
  const admins = await prisma.publisherMembership.count({
    where: {
      role: 'ADMIN',
      account: { username, active: true },
      workspace: { name: workspace, active: true },
    },
  });
  if (admins !== 1 || (await prisma.publisherMembership.count()) !== 1) throw new Error();
  console.log('Westermann · persönliches Konto aktiv · ADMIN ausschließlich in diesem Arbeitsbereich');
}
run()
  .catch(() => {
    console.error('Einrichtung oder Kontrolle fehlgeschlagen. Aktiven Bestand prüfen.');
    process.exitCode = 4;
  })
  .finally(disconnectDatabase);
NODE
)

check_workspace() {
  local app=$1 phase=$2
  [[ "$(docker inspect --format '{{.Config.Image}}' "$app")" == "$release_image" ]]
  printf '%s · %s\n' "$app" "$phase"
  docker exec -i "$app" node --input-type=commonjs -e "$program" "$phase"
}

for app in "${apps[@]}"; do check_workspace "$app" check; done
check_workspace arsnova-v3-app provision <&3
exec 3<&-
for app in "${apps[@]}"; do check_workspace "$app" verify; done
