#!/usr/bin/env bash
# Fail-fast: Build und Docker-Daemon müssen nativ auf der Zielplattform laufen.
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/deploy/lib-arch.sh
source "$SCRIPT_DIR/../deploy/lib-arch.sh"

expected_arch="$(normalize_docker_arch "${1:?arch required}")"
image_ref="${2:-}"
if ! is_known_deploy_arch "$expected_arch"; then
  echo "Fehler: unbekannte Build-Architektur: $expected_arch." >&2
  exit 1
fi

runner_platform="$(uname -s | tr '[:upper:]' '[:lower:]')/$(normalize_docker_arch "$(uname -m)")"
docker_platform="$(docker info --format '{{.OSType}}')/$(docker_host_architecture)"
expected_platform="linux/$expected_arch"
if [[ "$runner_platform" != "$expected_platform" || "$docker_platform" != "$expected_platform" ]]; then
  echo "Fehler: Runner=$runner_platform Docker=$docker_platform erwartet=$expected_platform." >&2
  exit 1
fi

if [[ -n "$image_ref" ]]; then
  image_platform="$(docker image inspect --format '{{.Os}}/{{.Architecture}}' "$image_ref")"
  if [[ "$image_platform" != "$expected_platform" ]]; then
    echo "Fehler: Image $image_ref ist $image_platform, erwartet $expected_platform." >&2
    exit 1
  fi
fi

echo "Nativer Plattformnachweis OK ($expected_platform${image_ref:+, Image=$image_ref})."
