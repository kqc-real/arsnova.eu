#!/usr/bin/env bash
# Liefert die Deploy-Matrix für den aktuellen Main-Release.
set -euo pipefail

arm64='{"arch":"arm64","environment":"production","secret_suffix":""}'
amd64='{"arch":"amd64","environment":"production-amd64","secret_suffix":"_AMD64"}'
case "${DEPLOY_TARGETS:-arm64}" in
  arm64) targets="[$arm64]" ;;
  amd64) targets="[$amd64]" ;;
  arm64,amd64 | amd64,arm64) targets="[$arm64,$amd64]" ;;
  *)
    echo 'DEPLOY_TARGETS muss arm64, amd64 oder arm64,amd64 sein.' >&2
    exit 1
    ;;
esac
printf 'targets=%s\n' "$targets"
