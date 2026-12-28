#!/usr/bin/env bash
# Führt den Digest-Deploy und die Replikatfreigabe unter derselben Sperre aus.
set -euo pipefail

root=$(cd -- "${DEPLOY_DIR:?DEPLOY_DIR fehlt}" && pwd)
cd "$root"
# Das Bootstrap lädt den Runner und die Sperre aus dem Ziel-Commit.
# Erst unter der Sperre darf der gemeinsame Arbeitsbaum wechseln.
[[ "${DEPLOY_SHA:-}" =~ ^[a-f0-9]{40}$ ]] || {
  echo 'DEPLOY_SHA muss eine Commit-SHA sein.' >&2
  exit 1
}
run_key="${DEPLOY_RUN_KEY:-}"
if [[ -n "$run_key" && ! "$run_key" =~ ^[0-9]+-[0-9]+$ ]]; then
  echo 'DEPLOY_RUN_KEY muss aus Lauf-ID und Versuch bestehen.' >&2
  exit 1
fi
# Ein technisch erreichbares Produktionssystem darf keinen AMD64-Test bestätigen.
if [[ -n "$run_key" ]]; then
  case "${ARSNOVA_REQUIRED_DEPLOY_ARCH:-}:${DEPLOY_SMOKE_URL:-}" in
    arm64:https://arsnova.eu|amd64:https://arsnova.click) ;;
    *) echo 'HTTPS-Testziel passt nicht zur CI-Architektur.' >&2; exit 1 ;;
  esac
fi
lock_lib=$(git show "$DEPLOY_SHA:scripts/deploy/lib-operation-lock.sh")
# shellcheck disable=SC1091
source /dev/stdin <<<"$lock_lib"
lock_operation "$root" release

git checkout --detach --force "$DEPLOY_SHA"
# shellcheck disable=SC1091
source "$root/scripts/deploy/lib-deploy-state.sh"
# shellcheck disable=SC1091
source "$root/scripts/deploy/lib-image-ref.sh"
# shellcheck disable=SC1091
source "$root/scripts/deploy/lib-arch.sh"
# shellcheck disable=SC1091
source "$root/scripts/deploy/lib-llm-policy.sh"
require_canonical_deploy_image "${DEPLOY_IMAGE:-}" DEPLOY_IMAGE
require_canonical_deploy_image "${DEPLOY_SPACY_IMAGE:-}" DEPLOY_SPACY_IMAGE
require_canonical_deploy_image "${DEPLOY_ENCODER_IMAGE:-}" DEPLOY_ENCODER_IMAGE
if [[ "$DEPLOY_IMAGE" == "$DEPLOY_SPACY_IMAGE" ||
  "$DEPLOY_ENCODER_IMAGE" == "$DEPLOY_IMAGE" || "$DEPLOY_ENCODER_IMAGE" == "$DEPLOY_SPACY_IMAGE" ]]; then
  echo 'Fehler: App, spaCy und E5 benötigen unterschiedliche Image-Digests.' >&2
  exit 1
fi
if [[ ! "${DEPLOY_SMOKE_URL:-}" =~ ^https://[a-zA-Z0-9.-]+(:[0-9]+)?$ ||
  "${DEPLOY_SMOKE_URL#https://}" =~ ^[0-9.]+(:[0-9]+)?$ ]]; then
  echo 'DEPLOY_SMOKE_URL muss eine HTTPS-URL mit TLS-Hostnamen sein.' >&2
  exit 1
fi

state_dir=$(deploy_state_dir "$root" "${DEPLOY_DIR:-}")
initial_image='' initial_sha=''
load_current_deploy_state "$state_dir" initial_image initial_sha
require_canonical_deploy_image "$initial_image" 'Last-known-good-Image'
require_valid_deploy_sha "$initial_sha" 'Last-known-good-SHA'

# Ein Image-Recover kann den Arbeitsbaum auf einen älteren Commit umschalten.
# Für die restliche Transaktion bleibt der Operator aus dem Release-Commit aktiv.
release_tmp=$(mktemp -d)
# shellcheck disable=SC2317,SC2329 # EXIT trap
cleanup_release() {
  rm -f -- "$release_tmp/operator" "$release_tmp/nginx-pools" "$release_tmp/operation-lock" "$release_tmp/smoke.mjs"
  rmdir -- "$release_tmp"
  unlock_operation
}
trap cleanup_release EXIT
cp -- "$root/scripts/verify-production-serving.mjs" "$release_tmp/smoke.mjs"
cp -- "$root/scripts/prod-replicas.sh" "$release_tmp/operator"
cp -- "$root/deploy/production/nginx-pools.sh" "$release_tmp/nginx-pools"
printf '%s\n' "$lock_lib" >"$release_tmp/operation-lock"
export ARSNOVA_RELEASE_ROOT="$root"
export ARSNOVA_RELEASE_POOL_HELPER="$release_tmp/nginx-pools"
export ARSNOVA_RELEASE_LOCK_LIB="$release_tmp/operation-lock"

replicas() {
  bash "$release_tmp/operator" "$@"
}

smoke() {
  local expected="$1" running
  running=$(docker inspect --format '{{.Config.Image}}' arsnova-v3-app) || return 1
  echo "HTTPS-Smoke $DEPLOY_SMOKE_URL (CI-Lauf ${run_key:-manuell}, Architektur ${ARSNOVA_REQUIRED_DEPLOY_ARCH:-Host})"
  echo "App-Image erwartet: $expected, laufend: $running"
  if [[ "$running" != "$expected" ]]; then
    echo 'Der laufende App-Digest weicht vom freigegebenen Image ab.' >&2
    return 1
  fi
  docker exec -i arsnova-v3-app node --input-type=module - "$DEPLOY_SMOKE_URL" --verify-instance-create-policy \
    <"$release_tmp/smoke.mjs"
}

record_public_smoke() {
  local outcome="$1" tmp
  [[ -n "$run_key" ]] || return 0
  if [[ -d "$state_dir/public-smoke.state" ]]; then
    echo 'Fehler: Öffentliches Smoke-Ergebnis konnte nicht gespeichert werden.' >&2
    return 1
  fi
  tmp="$(mktemp "$state_dir/.public-smoke.XXXXXX")" || return 1
  if ! printf '%s %s %s\n' "$run_key" "$DEPLOY_SHA" "$outcome" >"$tmp" ||
    ! mv -f -- "$tmp" "$state_dir/public-smoke.state"; then
    rm -f -- "$tmp"
    echo 'Fehler: Öffentliches Smoke-Ergebnis konnte nicht gespeichert werden.' >&2
    return 1
  fi
}

check_replica_encoders() {
  local app
  local -a app_containers=(arsnova-v3-app-b)
  if [[ "$target_topology" == enable-third ]]; then app_containers+=(arsnova-v3-app-c); fi
  for app in "${app_containers[@]}"; do
    docker exec -i "$app" node --input-type=module - \
      --encoder-release "${DEPLOY_DISABLE_PRIVATE_LLM:-false}" <"$root/deploy/text-analysis-readiness.mjs" || return 1
  done
}

check_release_smoke() {
  local outcome=failure status=0
  if smoke "$DEPLOY_IMAGE"; then
    outcome=success
  else
    status=$?
  fi
  record_public_smoke "$outcome" || true
  return "$status"
}

prune_release_videos() {
  local current_image='' current_sha='' previous_image='' previous_sha=''
  load_current_deploy_state "$state_dir" current_image current_sha || return 1
  load_previous_deploy_state "$state_dir" previous_image previous_sha || return 1
  [[ "$current_sha" == "$DEPLOY_SHA" && "$current_image" == "$DEPLOY_IMAGE" ]] || return 1
  if [[ "$initial_sha" != "$current_sha" && "$initial_sha" != "$previous_sha" ]]; then
    return 1
  fi
  python3 -B "$root/scripts/prune_videos.py" "$current_sha" "$previous_sha"
}

restore_release() {
  local current_image='' current_sha='' previous_image='' previous_sha='' action
  read_snapshot "$state_dir/current.state" current_image current_sha || return 1
  if [[ "$current_image" == "$initial_image" && "$current_sha" == "$initial_sha" ]]; then
    action=--recover
  elif [[ "$current_image" == "$DEPLOY_IMAGE" && "$current_sha" == "$DEPLOY_SHA" ]] &&
    read_snapshot "$state_dir/previous.state" previous_image previous_sha &&
    [[ "$previous_image" == "$initial_image" && "$previous_sha" == "$initial_sha" ]]; then
    action=--rollback
  else
    echo 'Deploy-State stimmt nicht mit dem vorherigen verifizierten Release überein.' >&2
    return 1
  fi

  replicas drain &&
    bash "$root/scripts/deploy.sh" "$action" &&
    replicas "$restore_topology" || return 1
  echo 'Vorheriger Digest und Topologie sind wieder bereit.'
  smoke "$initial_image"
}

replicas check
initial_mode=$(replicas mode)
restore_topology=up
target_topology=up
case "$initial_mode" in
  dual|primary) ;;
  triple) restore_topology=enable-third; target_topology=enable-third ;;
  single) restore_topology=rollback ;;
  *) echo 'Nginx-Modus vor Rollout unbekannt.' >&2; exit 1 ;;
esac

# Beide Ziel-Images vor der Replikatumschaltung prüfen und den Rückweg absichern.
if [[ "$(docker inspect --format '{{.Config.Image}}' arsnova-v3-app)" != "$initial_image" ]]; then
  echo 'Laufendes Image stimmt nicht mit current.state überein.' >&2
  exit 1
fi
docker pull "$DEPLOY_IMAGE"
require_image_compatible_with_host "$DEPLOY_IMAGE"
docker pull "$DEPLOY_SPACY_IMAGE"
require_image_compatible_with_host "$DEPLOY_SPACY_IMAGE"
docker pull "$DEPLOY_ENCODER_IMAGE"
require_image_compatible_with_host "$DEPLOY_ENCODER_IMAGE"
docker image inspect "$initial_image" >/dev/null
case "${DEPLOY_DISABLE_PRIVATE_LLM:-false}" in
  true) disable_private_llm "$root/.env.production" ;;
  false) ;;
  *) echo 'DEPLOY_DISABLE_PRIVATE_LLM muss true oder false sein.' >&2; exit 1 ;;
esac
# Validate public media before changing the serving topology.
if [[ -f scripts/videos.py ]]; then
  python3 scripts/videos.py --server
fi
if replicas rollback &&
  DEPLOY_REQUIRE_SPACY=true DEPLOY_REQUIRE_ENCODER=true bash "$root/scripts/deploy.sh" &&
  replicas "$target_topology" &&
  check_replica_encoders &&
  check_release_smoke; then
  # Maintenance must never trigger a rollback of a healthy release.
  if ! prune_release_videos; then
    echo 'Warnung: Videoarchiv konnte nicht vollständig bereinigt werden. Deploy-State und Archiv prüfen.' >&2
  fi
  echo 'Release inklusive Replikat-Readiness und öffentlichem Smoke-Test abgeschlossen.'
  exit 0
fi

echo 'Release fehlgeschlagen. Stelle das vorherige Image und die Topologie wieder her.' >&2
if restore_release; then
  echo 'Automatischer Rollback abgeschlossen. Der fehlgeschlagene Release bleibt fehlgeschlagen.' >&2
else
  echo 'Automatischer Rollback fehlgeschlagen. Status und Logs der Produktion prüfen.' >&2
fi
exit 1
