#!/usr/bin/env bash
# Getrennt installierter Betriebsjob. Ausschließlich manuell auf dem AMD64-Host.
# Keine Anmeldung, kein Download und kein Bezug von Skripten aus dem Wechselplan.
set -euo pipefail
umask 077
# Nur der selbst berechnete Prüfwert gehört auf stdout.
exec 3>&1 1>&2
[[ $# == 1 ]] || exit 2
case "$1" in
  prepare-first|bridge|prepare|update|rollback|rollback-images|restore) ;;
  *) exit 2 ;;
esac
legacy_sha=5751a4a4acbae158e14b08d97c9c10a13ae8abfe
action=$1
[[ "${PILOT_APPROVED_ACTION:-}" == "$action" &&
   "${DEPLOY_TARGETS:-}" == amd64 && "${DEPLOY_HOST:-}" == arsnova.click &&
   "${DEPLOY_ENVIRONMENT:-}" == production-amd64 && "${ARSNOVA_REQUIRED_DEPLOY_ARCH:-}" == amd64 &&
   "${DEPLOY_SMOKE_URL:-}" == https://arsnova.click ]] || exit 2
[[ "${AMD64_PLAN_PATH:-}" == /* && "${AMD64_PROFILES_PATH:-}" == /* && "${DEPLOY_DIR:-}" == /* ]] || exit 2
[[ -z "${DOCKER_HOST:-}" && -z "${DOCKER_CONTEXT:-}" ]] || exit 2
export DOCKER_HOST=unix:///var/run/docker.sock
export GIT_NO_LAZY_FETCH=1 GIT_ALLOW_PROTOCOL=file ARSNOVA_PILOT_OFFLINE=true
trusted=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
cd -- "$DEPLOY_DIR"
root=$(pwd -P)
[[ "$trusted" != "$root/scripts" ]]
# shellcheck disable=SC1091
source "$trusted/deploy/lib-arch.sh"
# shellcheck disable=SC1091
source "$trusted/deploy/lib-image-ref.sh"
# shellcheck disable=SC1091
source "$trusted/deploy/lib-deploy-state.sh"
# shellcheck disable=SC1091
source "$trusted/deploy/lib-operation-lock.sh"
[[ "$(docker_host_architecture)" == amd64 ]]
lock_operation "$root" release

export ARSNOVA_RELEASE_ROOT="$root"
export ARSNOVA_RELEASE_LOCK_LIB="$trusted/deploy/lib-operation-lock.sh"
export ARSNOVA_RELEASE_POOL_HELPER="$trusted/../deploy/production/nginx-pools.sh"
replicas() { bash "$trusted/prod-replicas.sh" "$@"; }
profile() { node "$trusted/phase-0b/pilot-profile.mjs" "$action" "$1" < "$AMD64_PROFILES_PATH"; }
state="$root/.deploy-state"
replicas check
PILOT_TOPOLOGY=$(replicas mode)
export PILOT_TOPOLOGY
apps=(app app-b)
case "$PILOT_TOPOLOGY" in
  dual) topology=up ;;
  triple) topology=enable-third; apps+=(app-c) ;;
  *) exit 1 ;;
esac

live() {
  local name=$1 ref=$2 id
  id=$(docker image inspect --format '{{.Id}}' "$ref")
  [[ "$(docker inspect --format '{{.State.Running}} {{.Config.Image}} {{.Image}}' "arsnova-v3-$name")" == "true $ref $id" ]]
}
inspect_release() {
  local app generation=current
  read_snapshot "$state/current.state" RUNNING_IMAGE RUNNING_SHA RUNNING_SPACY_IMAGE RUNNING_ENCODER_IMAGE
  [[ "$(git rev-parse HEAD)" == "$RUNNING_SHA" && "$(replicas mode)" == "$PILOT_TOPOLOGY" ]]
  if [[ "$RUNNING_SHA" == "$legacy_sha" ]]; then
    case "$action" in prepare-first|bridge|restore) generation=legacy ;; *) exit 1 ;; esac
  fi
  for app in "${apps[@]}"; do
    live "$app" "$RUNNING_IMAGE"
    docker exec "arsnova-v3-$app" node -e '
      const e=process.env;
      if(e.NODE_ENV!=="production" || (process.argv[1]!=="legacy" && e.PUBLISHER_RUNS_ENABLED!=="true") ||
        e.PUBLIC_FRONTEND_URL?.split(",")[0] !== "https://arsnova.click") process.exit(1)' "$generation"
  done
  live pdf-worker "$RUNNING_IMAGE"
  live yjs-relay "$RUNNING_IMAGE"
  live spacy "$RUNNING_SPACY_IMAGE"
  live wordcloud-encoder "$RUNNING_ENCODER_IMAGE"
}
inspect_release
export RUNNING_IMAGE RUNNING_SHA RUNNING_SPACY_IMAGE RUNNING_ENCODER_IMAGE
git diff --quiet HEAD --
commits=("$RUNNING_SHA" "${DEPLOY_SHA:?}")
if [[ "$action" == prepare-first ]]; then commits+=("${BRIDGE_SHA:?}"); fi
# Die ursprüngliche Videoverwaltung kann sonst fehlende Snapshots per Fetch nachladen.
if [[ "$RUNNING_SHA" == "$legacy_sha" || "$DEPLOY_SHA" == "$legacy_sha" ]]; then
  git cat-file -e 'a39e59359979b59213c198cb9e388480713196f6^{commit}'
  git cat-file -e 'fcaa7efb96a5c9989891263edeeab0325dc17633^{commit}'
fi
for sha in "${commits[@]}"; do
  require_valid_deploy_sha "$sha" SHA
  git cat-file -e "$sha^{commit}"
  if [[ "$sha" == "$legacy_sha" ]]; then
    case "$action:$RUNNING_SHA:$DEPLOY_SHA" in
      prepare-first:"$legacy_sha":*|bridge:"$legacy_sha":*|restore:*:"$legacy_sha") continue ;;
      *) exit 1 ;;
    esac
  fi
  git grep -q ARSNOVA_PILOT_OFFLINE "$sha" -- scripts/deploy.sh
  git grep -q ARSNOVA_PILOT_OFFLINE "$sha" -- scripts/videos.py
done
refs=("$RUNNING_IMAGE" "$RUNNING_SPACY_IMAGE" "$RUNNING_ENCODER_IMAGE"
      "${DEPLOY_IMAGE:?}" "${DEPLOY_SPACY_IMAGE:?}" "${DEPLOY_ENCODER_IMAGE:?}")
if [[ "$action" == prepare-first ]]; then
  refs+=("${BRIDGE_IMAGE:?}" "${BRIDGE_SPACY_IMAGE:?}" "${BRIDGE_ENCODER_IMAGE:?}")
fi
for ref in "${refs[@]}"; do
  require_canonical_deploy_image "$ref" Image
  require_image_compatible_with_host "$ref"
done
for ref in postgres:16-alpine redis:7.4-alpine; do require_image_compatible_with_host "$ref"; done
previous_matches() {
  local old_image='' old_sha='' old_spacy='' old_encoder=''
  read_snapshot "$state/previous.state" old_image old_sha old_spacy old_encoder || return 1
  [[ "$old_image" == "$1" && "$old_sha" == "$2" && "$old_spacy" == "$3" && "$old_encoder" == "$4" ]]
}
if [[ "$action" == rollback || "$action" == rollback-images ]]; then
  previous_matches "$DEPLOY_IMAGE" "$DEPLOY_SHA" "$DEPLOY_SPACY_IMAGE" "$DEPLOY_ENCODER_IMAGE"
fi

# Unter derselben Sperre lesen, bestätigen und ausschließlich diese Werte verwenden.
observed=$(profile inspect)
read -r RUNNING_PROFILE AMD64_PROFILES_SHA256 <<<"$observed"
export RUNNING_PROFILE AMD64_PROFILES_SHA256
check="$trusted/phase-0b/check-candidate.mjs"
if [[ "$action" == prepare || "$action" == prepare-first ]]; then
  pin=$(node "$check" "$action")
  [[ "$pin" =~ ^[0-9a-f]{64}$ ]]
  # Git-Refs und nicht gestartete Container schützen die lokalen Objekte.
  git update-ref "refs/arsnova-pilot/$pin/base" "$RUNNING_SHA"
  git update-ref "refs/arsnova-pilot/$pin/rc" "$DEPLOY_SHA"
  if [[ "$action" == prepare-first ]]; then git update-ref "refs/arsnova-pilot/$pin/bridge" "$BRIDGE_SHA"; fi
  for i in "${!refs[@]}"; do
    docker create --pull never --network none --read-only --name "arsnova-pilot-$pin-$i" \
      --entrypoint /bin/false "${refs[i]}" >/dev/null
  done
  printf '%s\n' "$pin" >&3
  exit 0
fi
node "$check" "$action"
unset GH_TOKEN GITHUB_TOKEN
from_image=$RUNNING_IMAGE from_sha=$RUNNING_SHA from_spacy=$RUNNING_SPACY_IMAGE from_encoder=$RUNNING_ENCODER_IMAGE
if [[ "$action" == restore ]]; then
  # Nach dem RC-Rollback zeigt previous.state noch auf die Brücke.
  # Nur diesen bekannten Zustand durch das geprüfte Original ersetzen.
  if ! previous_matches "$DEPLOY_IMAGE" "$DEPLOY_SHA" "$DEPLOY_SPACY_IMAGE" "$DEPLOY_ENCODER_IMAGE"; then
    previous_matches "$from_image" "$from_sha" "$from_spacy" "$from_encoder"
    write_atomic_snapshot "$state/previous.state" "$DEPLOY_IMAGE" "$DEPLOY_SHA" "$DEPLOY_SPACY_IMAGE" "$DEPLOY_ENCODER_IMAGE"
  fi
fi
replicas drain
if [[ "$action" == update || "$action" == bridge ]]; then
  git checkout --detach "$DEPLOY_SHA"
  DEPLOY_REQUIRE_SPACY=true DEPLOY_REQUIRE_ENCODER=true bash scripts/deploy.sh
else
  bash scripts/deploy.sh --rollback
fi
replicas "$topology"
confirm_destination() {
  inspect_release
  [[ "$RUNNING_IMAGE" == "$DEPLOY_IMAGE" && "$RUNNING_SHA" == "$DEPLOY_SHA" &&
     "$RUNNING_SPACY_IMAGE" == "$DEPLOY_SPACY_IMAGE" && "$RUNNING_ENCODER_IMAGE" == "$DEPLOY_ENCODER_IMAGE" ]]
}
confirm_destination
if [[ "$action" == update ]]; then
  previous_matches "$from_image" "$from_sha" "$from_spacy" "$from_encoder"
  if ! profile apply || ! profile verify; then
    # Antwortverlust und Ablehnung trennen, unter derselben Sperre neu lesen.
    # Keine automatische Umschaltung. Die Startsperre bleibt bestehen.
    confirm_destination
    previous_matches "$from_image" "$from_sha" "$from_spacy" "$from_encoder"
    recovery=$(profile diagnose)
    printf 'Profilwechsel unbestätigt. %s benötigt eine getrennte Freigabe.\n' "$recovery" >&2
    exit 1
  fi
else
  if [[ "$action" == rollback ]]; then profile apply; fi
  profile verify
fi
docker exec -i arsnova-v3-app node --input-type=module - "$DEPLOY_SMOKE_URL" --verify-instance-create-policy \
  < "$trusted/verify-production-serving.mjs"
