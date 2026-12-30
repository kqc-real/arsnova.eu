#!/usr/bin/env bash
# Frischer Testbestand je Lauf. Keine Betriebsumgebung oder Serverzugänge erforderlich.
set -euo pipefail
cd "$(dirname "$0")/../.."

if [[ $# -gt 1 || ( $# -eq 1 && "$1" != --reuse-image ) ]]; then
  echo 'npm run setup:profiles [-- --reuse-image]' >&2
  exit 2
fi
docker info >/dev/null
if [[ ! -x node_modules/.bin/playwright ]]; then
  echo 'Zuerst im Repository npm ci ausführen.' >&2
  exit 1
fi
npm run build -w @arsnova/shared-types
node --test scripts/phase-0c/instanzprofile.test.mjs
npm run playwright:install

for image in postgres:16-alpine redis:7.4-alpine nginx:1.28-alpine; do
  docker image inspect "$image" >/dev/null 2>&1 || docker pull "$image"
done

export PUBLISHER_DUAL=1
export PUBLISHER_TEST_IMAGE=arsnova-0c:profiles
export PUBLISHER_TEST_METADATA=tmp/phase-0c/image.json
export PUBLISHER_SCREENSHOTS="${PUBLISHER_SCREENSHOTS:-tmp/phase-0c}"
mkdir -p tmp/phase-0c "$PUBLISHER_SCREENSHOTS"

if [[ $# -eq 0 ]]; then
  # Auch auf kleineren Rechnern mit begrenzter Docker-VM bauen.
  sed 's/^RUN npm run build:localize/RUN NG_BUILD_MAX_WORKERS=2 GOMAXPROCS=2 npm run build:localize/' Dockerfile |
    docker build -f - --tag "$PUBLISHER_TEST_IMAGE" --metadata-file "$PUBLISHER_TEST_METADATA" .
else
  # withPublishers gleicht die Image-ID vor dem Start mit den Build-Metadaten ab.
  if [[ ! -s "$PUBLISHER_TEST_METADATA" ]] || ! docker image inspect "$PUBLISHER_TEST_IMAGE" >/dev/null 2>&1; then
    echo 'Lokales Test-Image oder Build-Metadaten fehlen. Zuerst npm run setup:profiles ausführen.' >&2
    exit 1
  fi
  echo 'Verwende das zuvor gebaute App-Image. Aktuelle Änderungen am App-Code sind darin nicht enthalten.'
fi
node scripts/phase-0c/profiles.mjs
echo "Startseitenbilder liegen in $PUBLISHER_SCREENSHOTS"
