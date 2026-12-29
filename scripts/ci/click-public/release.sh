#!/usr/bin/env bash
# Ausschließlich der bereits getrennte, öffentliche Westermann-Test auf AMD64.
set -Eeuo pipefail
umask 077
stage=Zuordnung
trap 'echo "STOP $stage · Zeile $LINENO" >&2' ERR
[[ $# == 1 && "$1" == inspect ]]
project=arsnova-staging-916-3104
root=/home/deploy/arsnova.eu
testroot=/home/deploy/$project
base=$testroot/.private
owner=$root/.arsnova-prod-operation.lock/amd64-public-test-916
dir=$base/test-31c47ca80e065731f241c873cb3cb866e9748e41
edge=click-916-public
old=(arsnova-v3-app arsnova-v3-app-b arsnova-v3-yjs-relay)
real=(3000 3001 13100 13101 13202)
[[ "$(uname -m)" == x86_64 && "$(id -un)" == deploy ]]
[[ "$(readlink "$base/public-916")" == "$dir" && "$(cat "$owner")" == "$dir" ]]
exec 9<"$base/edge.lock"
flock -n 9
original() (
  cd "$root"
  check_state
  sha256sum --status -c "$dir/original.sha256"
  [[ "$(docker inspect -f '{{.Id}}' "${old[@]}")" == "$(cat "$dir/original.ids")" ]]
  for c in "${old[@]}"; do
    [[ "$(docker inspect -f '{{.State.Running}}' "$c")" == false ]]
  done
  [[ "$(docker inspect -f '{{.Id}}' "$edge")" == "$(cat "$dir/gateway.id")" ]]
  [[ "$(docker inspect -f '{{.State.Running}} {{index .Config.Labels "click.public916"}}' "$edge")" == "true $dir" ]]
  [[ "$(readlink "$base/public-916")" == "$dir" && "$(cat "$owner")" == "$dir" ]]
)
original
cd "$testroot"
[[ "$(pwd -P)" == "$testroot" && -f .private/env && ! -L .private/env ]]
stage=Trennung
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

dc() {
  docker compose -p "$project" --env-file .private/env -f docker-compose.staging.yml \
    -f docker-compose.staging.text-analysis.yml -f scripts/ci/click-preview/preview.yml "$@"
}
stage=Konfiguration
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
for v in d["volumes"].values(): assert not v.get("external") and v["name"].startswith(d["name"]+"_")
for n in ["app-a","app-b"]:
 s=d["services"][n]
 assert s["entrypoint"]==["node","apps/backend/dist/index.js"]
 e=s["environment"]
 assert e["PUBLISHER_RUNS_ENABLED"]=="true" and e["PUBLIC_FRONTEND_URL"]=="https://arsnova.click"
 assert e["DATABASE_URL"]==e["PUBLISHER_RUNS_DATABASE_URL"] and e["DATABASE_URL"].startswith("postgresql://arsnova_publisher_app:") and e["DATABASE_URL"].endswith("@postgres:5432/arsnova_staging")
 assert e["REDIS_URL"].endswith("@redis:6379")'
stage=Referenzen
for svc in app-a app-b yjs-relay pdf-worker spacy encoder; do
  id=$(service "$svc")
  [[ "$(dc ps -q "$svc")" == "$(docker inspect -f '{{.Id}}' "$id")" ]]
  [[ "$(docker inspect -f '{{.State.Health.Status}}' "$id")" == healthy ]]
  ref=$(docker inspect -f '{{.Config.Image}}' "$id")
  [[ "$ref" =~ ^ghcr.io/kqc-real/arsnova.eu@sha256:[0-9a-f]{64}$ ]]
  [[ "$(docker image inspect -f '{{.Architecture}} {{.Id}}' "$ref")" == "amd64 $(docker inspect -f '{{.Image}}' "$id")" ]]
  echo "OK $svc $ref"
done
stage=Probe
probe 2 "${real[@]}"
echo 'OK öffentlich HTTPS, Profil 2, beide Apps, WebSocket, Relay'
df -Pk /home/deploy | awk 'END {print "Freier Platz KiB", $4}'
sha256sum docker-compose.staging.yml docker-compose.staging.text-analysis.yml scripts/ci/click-preview/preview.yml "$dir/edge.conf" "$dir/switch.sh" | cut -d' ' -f1
stage=Leerlauf
idle_db "$(service postgres)"
feedback_idle "$(service app-a)"
quiet "$(service app-a)" "$(service app-b)" "$(service yjs-relay)"
echo 'OK keine laufende Klasse, kein eigenständiges Feedback, kein aktiver WebSocket'
