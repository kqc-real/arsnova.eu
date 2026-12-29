#!/usr/bin/env bash
# Gemeinsame lesende Prüfungen für den öffentlichen Test auf AMD64.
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
