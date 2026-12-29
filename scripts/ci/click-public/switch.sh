#!/usr/bin/env bash
# Betreiberfreigabe nur für die isolierte öffentliche Testinstanz auf arsnova.click.
# Keine Migration, keine Änderungen an den Datenbanken, am Host-Nginx oder an .env.
set -Eeuo pipefail
umask 077
action=${1:?check|on|off}
[[ $# == 1 && "$action" =~ ^(check|on|off)$ ]]
project=arsnova-staging-916-3104
root=/home/deploy/arsnova.eu
base=/home/deploy/$project/.private
dir=$(cd "$(dirname "$0")" && pwd -P)
[[ "$dir" =~ ^/home/deploy/arsnova-staging-916-3104/.private/test-[0-9a-f]{40}$ ]]
[[ "$(uname -m)" == x86_64 && "$(id -un)" == deploy ]]
cd "$root"
exec 9>"$base/edge.lock"
flock -n 9
lock=$root/.arsnova-prod-operation.lock
owner=$lock/amd64-public-test-916
link=$base/public-916
old=(arsnova-v3-app arsnova-v3-app-b arsnova-v3-yjs-relay)
test_edge=click-916-check
edge=click-916-public
real=(3000 3001 13100 13101 13202)
trial=(19300 19301 19310 19311 19302)
picked='' pending=0 locked=0
stage='Plattform'
trap 'echo "STOP $stage · Zeile $LINENO" >&2' ERR

service() {
  local id
  id=$(docker ps -q --filter "label=com.docker.compose.project=$project" --filter "label=com.docker.compose.service=$1")
  [[ "$id" =~ ^[0-9a-f]{12,64}$ ]] || return 1
  printf '%s' "$id"
}

check_state() {
  [[ "$(git rev-parse HEAD)" == 5751a4a4acbae158e14b08d97c9c10a13ae8abfe ]]
  git diff --quiet HEAD -- scripts/deploy scripts/prod-replicas.sh
  [[ "$(bash scripts/prod-replicas.sh mode </dev/null)" == dual ]]
  [[ ! -e .deploy-state/candidate.state ]]
  grep -Fxq 'SHA=5751a4a4acbae158e14b08d97c9c10a13ae8abfe' .deploy-state/current.state
  for c in "${old[@]}"; do
    [[ "$(docker inspect -f '{{.Config.Image}}' "$c")" == ghcr.io/kqc-real/arsnova.eu@sha256:5549b44852e109fa7ebce1fb7595523e19c0932e4f24daeaf6322ec4f0e72fa4 ]]
  done
}

idle_db() {
  local db=$1 r
  r=$(docker exec -i "$db" sh -ec 'exec psql -X -Atq -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<'SQL'
BEGIN READ ONLY;
SET LOCAL statement_timeout='5s';
SELECT NOT EXISTS(SELECT FROM "Session" WHERE status <> 'FINISHED');
COMMIT;
SQL
  )
  [[ "$r" == t ]] || { echo 'STOP Laufende Klasse oder unklarer Zustand'; return 1; }
}

quiet() {
  local c
  for c in "$@"; do
    docker exec -i "$c" node --input-type=module - <<'NODE'
import {readFileSync,existsSync} from "node:fs";
for (const tab of ["/proc/net/tcp", "/proc/net/tcp6"]) {
  if (tab.endsWith("6") && !existsSync(tab)) continue;
  const rows=readFileSync(tab,"ascii").trim().split("\n").slice(1);
  for (const row of rows) {
    const [,address,,state]=row.trim().split(/\s+/);
    if (state==="01" && [3001,3002].includes(parseInt(address.split(":").at(-1),16))) {
      console.log("STOP WebSocket oder aktive Relay-Verbindung");
      process.exit(1);
    }
  }
}
NODE
  done
}

feedback_idle() {
  docker exec -i "$1" node --input-type=module - <<'NODE'
import Redis from "ioredis";
const redis=new Redis(process.env.REDIS_URL,{connectTimeout:3000,maxRetriesPerRequest:1,retryStrategy:()=>null});
redis.on("error",()=>{});
try {
  let n="0";
  do {
    const [next,keys]=await redis.scan(n,"MATCH","qf:*","COUNT",200);
    n=next;
    for(const k of keys.filter(k=>/^qf:[^:]+$/.test(k))){
      const v=await redis.get(k);
      if(v && JSON.parse(v).sessionBound!==true) throw Error();
    }
  } while(n!=="0");
} catch {
  console.error("STOP Eigenständiges Feedback oder Prüffehler");
  process.exitCode=1;
} finally { redis.disconnect(); }
NODE
}

probe() {
  python3 - "$@" <<'PY'
import os,base64,sys,json,http.client,ssl
version,a,aw,b,bw,y=map(int,sys.argv[1:])
def check(port,path,ws=False,tls=False):
    if tls:
        import socket
        c=http.client.HTTPSConnection("arsnova.click",443,timeout=6,context=ssl.create_default_context())
        c._create_connection=lambda addr,*args,**kwargs:socket.create_connection(("127.0.0.1",443),6)
    else:
        c=http.client.HTTPConnection("127.0.0.1",port,timeout=6)
    try:
        headers={"Host":"arsnova.click","Origin":"https://arsnova.click","X-Forwarded-Proto":"https"}
        if ws:
            headers.update({"Connection":"Upgrade","Upgrade":"websocket","Sec-WebSocket-Version":"13","Sec-WebSocket-Key":base64.b64encode(os.urandom(16)).decode()})
        c.request("GET",path,headers=headers)
        r=c.getresponse()
        assert r.status==(101 if ws else 200),(port,path,r.status)
        assert not r.getheader("X-Arsnova-Preview")
        if not ws: return r.read()
    finally: c.close()
for port in [a,b,443]:
    if port==443 and a!=3000: continue
    get=lambda path:check(port,path,tls=port==443)
    assert b'"redis":"ok"' in get("/trpc/health.check")
    assert b"<app-root" in get("/de/publisher/login")
    if version==2:
        data=json.loads(get("/trpc/publisher.presentation"))["result"]["data"]
        assert data["version"]==2 and data["creation"]=="EDITORIAL" and data["editorialAccess"] is True
        assert data["branding"]["name"]=="Westermann (Test)"
for p in (aw,bw): check(p,"/",True)
if a==3000: check(443,"/trpc-ws",True,True)
check(y,"/")
PY
}

create_gateway() {
  local name=$1
  shift
  local ports=() port
  for port in 13000 13001 13100 13101 13202; do
    ports+=(-p "127.0.0.1:$1:$port/tcp")
    shift
  done
  picked=$(docker create --name "$name" --label "click.public916=$dir" --network "${project}_ingress" \
    "${ports[@]}" --user nginx --read-only --cap-drop=ALL --security-opt=no-new-privileges \
    --tmpfs /tmp:rw,noexec,nosuid,nodev,size=8m,mode=1777 --pids-limit 32 --memory 96m \
    --ulimit nofile=16384:16384 \
    --mount "type=bind,src=$dir/edge.conf,dst=/etc/nginx/click.conf,readonly" \
    --entrypoint nginx "$image" -c /etc/nginx/click.conf -g 'daemon off;')
  docker network connect "${project}_default" "$picked"
}
start_gateway() {
  docker start "$picked" >/dev/null
  sleep 2
  if [[ "$(docker inspect -f '{{.State.Running}}' "$picked")" != true ]]; then
    docker logs --tail 4 "$picked" >&2
    return 1
  fi
  docker port "$picked" | awk 'BEGIN{n=0} $3~/^127\.0\.0\.1:/{n++} END{exit !(NR==5 && n==5)}'
}
remove_gateway() {
  [[ "$picked" =~ ^[a-f0-9]{64}$ ]] || return 1
  [[ "$(docker inspect -f '{{index .Config.Labels "click.public916"}}' "$picked")" == "$dir" ]] || return 1
  docker rm -f "$picked" >/dev/null || return 1
  picked=''
}

release_lock() {
  [[ "$(cat "$owner")" == "$dir" ]] || return 1
  if [[ -L "$link" && "$(readlink "$link")" == "$dir" ]]; then unlink "$link" || return 1; fi
  unlink "$owner" || return 1
  rmdir "$lock" || return 1
  locked=0
}
verify_original() {
  local c
  for c in "${old[@]}"; do
    [[ "$(docker inspect -f '{{.State.Running}} {{.State.Health.Status}}' "$c")" == 'true healthy' ]] || return 1
  done
  [[ "$(docker inspect -f '{{.HostConfig.RestartPolicy.Name}}' "${old[0]}")" == always ]] || return 1
  probe 1 "${real[@]}" || return 1
  bash scripts/prod-replicas.sh check </dev/null >/dev/null || return 1
}
restore() {
  echo 'RÜCKWEG Original wieder an die bisherigen Ports binden'
  docker update --restart=always "${old[0]}" >/dev/null || return 1
  docker start "${old[@]}" >/dev/null || return 1
  for _ in {1..40}; do
    if verify_original; then
      echo 'RÜCKWEG Original und Relay über HTTPS und Loopback bestätigt'
      return 0
    fi
    sleep 2
  done
  return 1
}
cleanup() {
  local result=$?
  trap - EXIT INT TERM HUP ERR
  set +e
  if [[ -n "$picked" ]]; then
    remove_gateway || { echo 'STOP Brücke prüfen, Sperre bleibt bestehen'; exit 2; }
  fi
  if [[ "$pending" == 1 ]]; then
    restore || { echo 'STOP Original prüfen, Sperre bleibt bestehen'; exit 2; }
  fi
  if [[ "$locked" == 1 ]]; then release_lock || exit 2; fi
  exit "$result"
}
trap cleanup EXIT
trap 'exit 130' INT HUP TERM

if [[ "$action" == off ]]; then
  stage=Rückgabe
  [[ "$(cat "$owner")" == "$dir" && "$(readlink "$link")" == "$dir" ]]
  check_state
  sha256sum --status -c "$dir/original.sha256"
  [[ "$(docker inspect -f '{{.Id}}' "${old[@]}")" == "$(cat "$dir/original.ids")" ]]
  [[ "$(docker inspect -f '{{.Id}}' "$edge")" == "$(cat "$dir/gateway.id")" ]]
  idle_db "$(service postgres)"
  feedback_idle "$(service app-a)"
  quiet "$(service app-a)" "$(service app-b)" "$(service yjs-relay)"
  # Testbestand und private Vorschau laufen weiter. Nur den öffentlichen Weg zurückgeben.
  picked=$(cat "$dir/gateway.id")
  pending=1 locked=1
  exit 0
fi

stage=Bestand
[[ ! -e "$link" && ! -L "$link" ]]
mkdir "$lock"
printf '%s\n' "$dir" > "$owner"
locked=1
check_state
for c in "${old[@]:1}"; do
  [[ "$(docker inspect -f '{{.HostConfig.RestartPolicy.Name}}' "$c")" == unless-stopped ]]
done
idle_db arsnova-v3-postgres
feedback_idle "${old[0]}"
quiet "${old[@]}"
verify_original
echo 'OK Original gesund und ungenutzt, Datenbank und Redis geprüft'
stage=Netztrennung
[[ "$(docker network inspect -f '{{.Internal}}' "${project}_default" "${project}_ingress")" == $'true\nfalse' ]]
[[ "$(docker inspect -f '{{.State.Health.Status}} {{.Config.Image}}' "$(service spacy)")" == 'healthy ghcr.io/kqc-real/arsnova.eu@sha256:ff3ebf7a9c854979a32de22139574478b89ec38e9bc9b004cd0d5b467814362e' ]]
[[ "$(docker inspect -f '{{.State.Health.Status}} {{.Config.Image}}' "$(service encoder)")" == 'healthy ghcr.io/kqc-real/arsnova.eu@sha256:1f1d7823cd09df35ef1076f032a7283c211a5f8f1367f93c43ade0f0e4896937' ]]
image=$(docker inspect -f '{{.Image}}' "$(service nginx)")
[[ "$(docker inspect -f '{{.Config.Image}}' "$(service nginx)")" == nginx:1.28-alpine ]]
args=$(docker exec "$(service nginx)" nginx -V 2>&1)
stage=Transport
{
  if [[ "$args" == *--with-stream=dynamic* ]]; then
    echo 'load_module /usr/lib/nginx/modules/ngx_stream_module.so;'
  else
    [[ "$args" == *--with-stream* ]]
  fi
  cat <<'CONF'
worker_processes 2;
pid /tmp/nginx.pid;
error_log /dev/stderr warn;
events { worker_connections 8192; }
stream {
  resolver 127.0.0.11 valid=3s ipv6=off;
  resolver_timeout 2s;
  proxy_connect_timeout 3s;
  proxy_timeout 180s;
  upstream http_a { zone http_a 64k; server app-a:3000 resolve; }
  upstream http_b { zone http_b 64k; server app-b:3000 resolve; }
  upstream ws_a { zone ws_a 64k; server app-a:3001 resolve; }
  upstream ws_b { zone ws_b 64k; server app-b:3001 resolve; }
  upstream relay { zone relay 64k; server yjs-relay:3002 resolve; }
  server { listen 13000; proxy_pass http_a; }
  server { listen 13001; proxy_pass ws_a; }
  server { listen 13100; proxy_pass http_b; }
  server { listen 13101; proxy_pass ws_b; }
  server { listen 13202; proxy_pass relay; }
}
CONF
} >"$dir/edge.conf"
chmod 644 "$dir/edge.conf"
stage=Vorprobe
create_gateway "$test_edge" "${trial[@]}"
start_gateway
probe 2 "${trial[@]}"
docker stop -t 5 "$picked" >/dev/null
start_gateway
probe 2 "${trial[@]}"
remove_gateway
echo 'OK Fünf lokale Ports, beide Profile der App-Replikate, beide WebSockets, Relay und Neustart'
stage=Rückweg
sha256sum .deploy-state/current.state .env.production > "$dir/original.sha256"
docker inspect -f '{{.Id}}' "${old[@]}" >"$dir/original.ids"
verify_original
echo 'OK Rückweg geprüft, Originalcontainer und Konfiguration eindeutig festgehalten'
if [[ "$action" == check ]]; then exit 0; fi

stage=Umschaltung
create_gateway "$edge" "${real[@]}"
printf '%s\n' "$picked" >"$dir/gateway.id"
ln -sT "$dir" "$link"
sha256sum --status -c "$dir/original.sha256"
idle_db arsnova-v3-postgres
feedback_idle "${old[0]}"
quiet "${old[@]}"
echo 'OK Direkt vor dem Wechsel keine aktive Klasse, kein eigenständiges Feedback, kein WebSocket'
pending=1
docker update --restart=unless-stopped "${old[0]}" >/dev/null
docker stop -t 20 "${old[@]}" >/dev/null
idle_db arsnova-v3-postgres
start_gateway
stage=HTTPS
probe 2 "${real[@]}"
docker update --restart=unless-stopped "$picked" >/dev/null
sha256sum --status -c "$dir/original.sha256"
check_state
echo 'OK Profil 2 per HTTPS, zwei Replikate, WebSocket und Relay. Original erhalten. AMD64-Betriebssperre bis Rückgabe.'
picked='' pending=0 locked=0
