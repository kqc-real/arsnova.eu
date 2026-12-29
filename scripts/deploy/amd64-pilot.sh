#!/usr/bin/env bash
# Getrennt installierter Betriebsjob. Ausschließlich manuell auf dem AMD64-Host.
# Keine Anmeldung, kein Download und kein Bezug von Skripten aus dem Wechselplan.
set -euo pipefail
umask 077
# Nur der selbst berechnete Prüfwert gehört auf stdout.
exec 3>&1 1>&2
[[ $# == 1 && ( "$1" == prepare || "$1" == update || "$1" == rollback ) ]] || exit 2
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
  local app
  read_snapshot "$state/current.state" RUNNING_IMAGE RUNNING_SHA RUNNING_SPACY_IMAGE RUNNING_ENCODER_IMAGE
  [[ "$(git rev-parse HEAD)" == "$RUNNING_SHA" && "$(replicas mode)" == "$PILOT_TOPOLOGY" ]]
  for app in "${apps[@]}"; do
    live "$app" "$RUNNING_IMAGE"
    docker exec "arsnova-v3-$app" node -e '
      const e=process.env;
      if(e.NODE_ENV!=="production" || e.PUBLISHER_RUNS_ENABLED!=="true" ||
        e.PUBLIC_FRONTEND_URL?.split(",")[0] !== "https://arsnova.click") process.exit(1)'
  done
  live pdf-worker "$RUNNING_IMAGE"
  live yjs-relay "$RUNNING_IMAGE"
  live spacy "$RUNNING_SPACY_IMAGE"
  live wordcloud-encoder "$RUNNING_ENCODER_IMAGE"
}
inspect_release
export RUNNING_IMAGE RUNNING_SHA RUNNING_SPACY_IMAGE RUNNING_ENCODER_IMAGE
git diff --quiet HEAD --
for sha in "$RUNNING_SHA" "${DEPLOY_SHA:?}"; do
  require_valid_deploy_sha "$sha" SHA
  git cat-file -e "$sha^{commit}"
  git grep -q ARSNOVA_PILOT_OFFLINE "$sha" -- scripts/deploy.sh
  git grep -q ARSNOVA_PILOT_OFFLINE "$sha" -- scripts/videos.py
done
refs=("$RUNNING_IMAGE" "$RUNNING_SPACY_IMAGE" "$RUNNING_ENCODER_IMAGE"
      "${DEPLOY_IMAGE:?}" "${DEPLOY_SPACY_IMAGE:?}" "${DEPLOY_ENCODER_IMAGE:?}")
for ref in "${refs[@]}"; do
  require_canonical_deploy_image "$ref" Image
  require_image_compatible_with_host "$ref"
done
for ref in postgres:16-alpine redis:7.4-alpine; do require_image_compatible_with_host "$ref"; done
if [[ "$action" == rollback ]]; then
  old_image='' old_sha='' old_spacy='' old_encoder=''
  read_snapshot "$state/previous.state" old_image old_sha old_spacy old_encoder
  [[ "$old_image" == "$DEPLOY_IMAGE" && "$old_sha" == "$DEPLOY_SHA" &&
     "$old_spacy" == "$DEPLOY_SPACY_IMAGE" && "$old_encoder" == "$DEPLOY_ENCODER_IMAGE" ]]
fi

# Unter derselben Sperre lesen, bestätigen und ausschließlich diese Werte verwenden.
observed=$(profile inspect)
read -r RUNNING_PROFILE AMD64_PROFILES_SHA256 <<<"$observed"
export RUNNING_PROFILE AMD64_PROFILES_SHA256
check="$trusted/phase-0b/check-candidate.mjs"
if [[ "$action" == prepare ]]; then
  pin=$(node "$check" prepare)
  [[ "$pin" =~ ^[0-9a-f]{64}$ ]]
  # Git-Refs und nicht gestartete Container schützen die lokalen Objekte.
  git update-ref "refs/arsnova-pilot/$pin/base" "$RUNNING_SHA"
  git update-ref "refs/arsnova-pilot/$pin/rc" "$DEPLOY_SHA"
  for i in "${!refs[@]}"; do
    docker create --pull never --network none --read-only --name "arsnova-pilot-$pin-$i" \
      --entrypoint /bin/false "${refs[i]}" >/dev/null
  done
  printf '%s\n' "$pin" >&3
  exit 0
fi
node "$check" "$action"
unset GH_TOKEN GITHUB_TOKEN
replicas drain
if [[ "$action" == update ]]; then
  git checkout --detach "$DEPLOY_SHA"
  DEPLOY_REQUIRE_SPACY=true DEPLOY_REQUIRE_ENCODER=true bash scripts/deploy.sh
else
  bash scripts/deploy.sh --rollback
fi
replicas "$topology"
inspect_release
[[ "$RUNNING_IMAGE" == "$DEPLOY_IMAGE" && "$RUNNING_SHA" == "$DEPLOY_SHA" &&
   "$RUNNING_SPACY_IMAGE" == "$DEPLOY_SPACY_IMAGE" && "$RUNNING_ENCODER_IMAGE" == "$DEPLOY_ENCODER_IMAGE" ]]
profile apply
profile verify
docker exec -i arsnova-v3-app node --input-type=module - "$DEPLOY_SMOKE_URL" --verify-instance-create-policy \
  < "$trusted/verify-production-serving.mjs"
