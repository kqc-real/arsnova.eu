"""CI-Imagewechsel im isolierten Redaktionstest auf arsnova.click (Betriebsprobe aus #922)."""

import argparse
import fcntl
import hashlib
import http.client
import json
import os
import platform
import pwd
import re
import signal
import socket
import ssl
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import NamedTuple

PROJECT = "arsnova-staging-916-3104"
ROOT = Path("/home/deploy") / PROJECT
PRIVATE = ROOT / ".private"
STATE = PRIVATE / "test-31c47ca80e065731f241c873cb3cb866e9748e41"
ORIGINAL = Path("/home/deploy/arsnova.eu")
GATEWAY = "click-916-public"
APPS = ("app-a", "app-b")
CHANGE = ("pdf-worker", "yjs-relay", *APPS)
KEEP = ("postgres", "redis", "qa-summary-redis", "nginx", "spacy", "encoder")
FILES = {
    "docker-compose.staging.yml": "196ae1346557fcc4b714c92285691628a1781adf5f987c61f0f50d47fa5838ab",
    "docker-compose.staging.text-analysis.yml": "470da3ff13e4ee45fb861aa496d03f8aa36d13ce7afb78feaba63d858a369020",
    "scripts/ci/click-preview/preview.yml": "5c00557ecf281ec2314bb7d8736235a64b3ffadcd7791fa93b5719fe445dc1af",
}
REGISTRY = "ghcr.io/kqc-real/arsnova.eu@sha256:"
INITIAL_SHA = "3104a43b46909c0119707d52a3084cc52103d009"
INITIAL_IMAGE = REGISTRY + "4902edca0dc84db237ce6242da07295a6341e1b9f8000ce0ff55d5d4c4976aa0"
OLD_BUILD = "7048f2b7395d0a18494dcfc4c0ba611a7cf494e8b6d3762b14d4198597fe5eaa"
# Das Testprojekt des Erststands hat keinen Migrations-Entrypoint.
CONTRACT = {
    "prisma": "824c67f47a45cc456a6e96bdfb5b3e041409d2aa",
    "scripts/deploy/publisher-runs.sql": "79aa751048f39ee993de0e1fdc1ee25715540b7c",
}
# Kein Zugriff auf einen durch die aufrufende Shell ausgewählten Docker-Kontext.
ENV = {
    "PATH": "/usr/bin:/bin",
    "HOME": "/home/deploy",
    "DOCKER_HOST": "unix:///var/run/docker.sock",
}


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def command(*args, stdin="", timeout=30, cwd=ROOT, image=None):
    env = ENV if image is None else dict(ENV, STAGING_IMAGE=image)
    # Compose-Ausgabe, Umgebungswerte und Nutzdaten nie in das Protokoll schreiben.
    result = subprocess.run(
        args,
        input=stdin,
        text=True,
        capture_output=True,
        timeout=timeout,
        env=env,
        cwd=cwd,
    )
    require(result.returncode == 0, f"{args[0]} {args[1]} fehlgeschlagen")
    return result.stdout.strip()


class Release(NamedTuple):
    sha: str
    image: str


def validate_release(sha, image):
    require(re.fullmatch("[0-9a-f]{40}", sha), "Commit fehlt")
    require(re.fullmatch(re.escape(REGISTRY) + "[0-9a-f]{64}", image), "Digest fehlt")
    if sha == INITIAL_SHA:
        require(image == INITIAL_IMAGE, "Unbekanntes Ausgangsimage")
    return Release(sha, image)


def requested():
    env = os.environ
    require(
        env.get("ARSNOVA_REQUIRED_DEPLOY_ARCH") == "amd64"
        and env.get("DEPLOY_SMOKE_URL") == "https://arsnova.click"
        and env.get("DEPLOY_DISABLE_PRIVATE_LLM") == "true"
        and env.get("DEPLOY_DIR") == str(ORIGINAL)
        and re.fullmatch(r"[0-9]+-[0-9]+", env.get("DEPLOY_RUN_KEY", "")),
        "Falsches CI-Ziel",
    )
    target = validate_release(env.get("DEPLOY_SHA", ""), env.get("DEPLOY_IMAGE", ""))
    # Der Ausgangsstand kann im separaten, flachen Server-Checkout fehlen.
    # Dessen exakte Referenz ist bereits durch validate_release gebunden.
    if target.sha == INITIAL_SHA:
        return target
    for path, digest in CONTRACT.items():
        require(
            command("git", "rev-parse", f"{target.sha}:{path}", cwd=ORIGINAL) == digest,
            "Testbestand erfordert eine getrennte Datenbankprüfung",
        )
    return target


def deployed(raw):
    refs = re.findall(rb"^STAGING_IMAGE=([^\r\n]+)$", raw, re.MULTILINE)
    require(len(refs) == 1, "Keine eindeutige Testreferenz")
    image = refs[0].decode("ascii")
    require(re.fullmatch(re.escape(REGISTRY) + "[0-9a-f]{64}", image), "Testdigest fehlt")
    variables = json.loads(command("docker", "image", "inspect", "-f", "{{json .Config.Env}}", image))
    versions = [v.split("=", 1)[1] for v in variables if v.startswith("APP_VERSION=")]
    require(len(versions) == 1, "Keine eindeutige App-Version")
    return validate_release(versions[0], image)


def compose(*args, **kwargs):
    files = [arg for path in FILES for arg in ("-f", path)]
    return command(
        "docker",
        "compose",
        "-p",
        PROJECT,
        "--env-file",
        ".private/env",
        *files,
        *args,
        **kwargs,
    )


def inspect(container, field):
    return json.loads(command("docker", "inspect", "-f", "{{json ." + field + "}}", container))


def fixed_files():
    for path, digest in {
        **FILES,
        STATE / "edge.conf": "cd497debf18f5678faa205afe1b259866adea06cf38d12ab78a40a801200354c",
        STATE / "switch.sh": "2c29a5cccd2195d8a9f32c4c9da8b5aed5edea19620ca7b62a15d13467f940f4",
    }.items():
        file = ROOT / path
        require(
            file.resolve() == file and hashlib.sha256(file.read_bytes()).hexdigest() == digest,
            "Geänderte Testkonfiguration",
        )
    require((PRIVATE / "public-916").readlink() == STATE, "Anderes Testziel")
    owner = ORIGINAL / ".arsnova-prod-operation.lock/amd64-public-test-916"
    require(owner.read_text().strip() == str(STATE), "Betriebssperre nicht zugeordnet")
    require(
        not (ORIGINAL / ".deploy-state/candidate.state").exists(),
        "Anderer Wechsel läuft",
    )
    command("sha256sum", "--status", "-c", str(STATE / "original.sha256"), cwd=ORIGINAL)
    original = ("arsnova-v3-app", "arsnova-v3-app-b", "arsnova-v3-yjs-relay")
    ids = [inspect(name, "Id") for name in original]
    require(ids == (STATE / "original.ids").read_text().splitlines(), "Original geändert")
    require(all(inspect(cid, "State.Running") is False for cid in ids), "Original aktiv")
    edge = inspect(GATEWAY, "Id")
    require(
        edge == (STATE / "gateway.id").read_text().strip()
        and inspect(edge, "Config.Labels").get("click.public916") == str(STATE),
        "Fremder Zugang",
    )
    return edge


def isolated(service, cid):
    def resources(name):
        volumes = {v["Source"] for v in inspect(name, "Mounts") if v["Type"] == "volume"}
        nets = {v["NetworkID"] for v in inspect(name, "NetworkSettings.Networks").values()}
        return volumes, nets

    for a, b in zip(resources(cid), resources("arsnova-v3-" + service)):
        require(a and b and a.isdisjoint(b), f"{service} nicht getrennt")


def check_config(image):
    config = json.loads(compose("config", "--format", "json", image=image))
    require(
        config["name"] == PROJECT and config["networks"]["default"]["internal"],
        "Testnetz",
    )
    for volume in config["volumes"].values():
        require(
            not volume.get("external") and volume["name"].startswith(PROJECT + "_"),
            "Projektfremdes Volume",
        )
    for name in CHANGE:
        service = config["services"][name]
        require(
            service["image"] == image
            and not service.get("ports")
            and not service.get("privileged")
            and service["read_only"],
            "Compose-Dienst",
        )
        for mount in service.get("volumes", []):
            if mount["type"] == "bind":
                require(
                    mount["read_only"] and ROOT in Path(mount["source"]).resolve().parents,
                    "Fremder Pfad",
                )
        if name in APPS:
            env = service["environment"]
            require(
                service["entrypoint"] == ["node", "apps/backend/dist/index.js"]
                and env["PUBLIC_FRONTEND_URL"] == "https://arsnova.click"
                and env["PUBLISHER_RUNS_ENABLED"] == "true"
                and env["OPEN_WEIGHT_LLM_ENABLED"] == "false"
                and env["INSTANCE_CREATE_SECRET"]
                and env["PUBLISHER_RUNS_DATABASE_URL"] == env["DATABASE_URL"]
                and env["DATABASE_URL"].startswith("postgresql://arsnova_publisher_app:")
                and env["DATABASE_URL"].endswith("@postgres:5432/arsnova_staging")
                and env["REDIS_URL"].endswith("@redis:6379"),
                "App-Zuordnung",
            )


def local_image(release):
    sha, ref = release
    result = command(
        "docker",
        "image",
        "inspect",
        "-f",
        "{{.Os}}/{{.Architecture}} {{.Id}} {{json .RepoDigests}}",
        ref,
    )
    arch, image_id, names = result.split(" ", 2)
    require(
        arch == "linux/amd64" and ref in json.loads(names),
        "Lokales Image nicht bestätigt",
    )
    variables = json.loads(command("docker", "image", "inspect", "-f", "{{json .Config.Env}}", ref))
    require(f"APP_VERSION={sha}" in variables, "Image-Version stimmt nicht")
    return image_id


def services(release):
    result = {}
    image_id = local_image(release)
    for name in (*KEEP, *CHANGE):
        cid = compose("ps", "-q", name)
        require(re.fullmatch("[0-9a-f]{64}", cid), "Dienst nicht eindeutig")
        labels = inspect(cid, "Config.Labels")
        require(
            labels["com.docker.compose.project"] == PROJECT
            and labels["com.docker.compose.service"] == name,
            "Fremder Dienst",
        )
        require(inspect(cid, "State.Health.Status") == "healthy", f"{name} nicht bereit")
        if name in CHANGE:
            require(
                inspect(cid, "Config.Image") == release.image and inspect(cid, "Image") == image_id,
                f"{name} hat einen anderen Stand",
            )
        if name in ("postgres", "redis"):
            isolated(name, cid)
        result[name] = cid
    require(
        command("docker", "port", result["nginx"], "8443/tcp") == "127.0.0.1:18916",
        "Unerwarteter Vorschauport",
    )
    return result


# Nur den Freigabestatus abfragen. Die Readiness öffnet kurz einen unbenannten
# pg.Client. Nur in diesem Fall einmal neu prüfen und stets exakte Übereinstimmung fordern.
IDLE_SQL = """
BEGIN READ ONLY;
SET LOCAL statement_timeout = '5s';
WITH connected AS (
  SELECT array_agg(DISTINCT application_name ORDER BY application_name) AS names FROM pg_stat_activity
  WHERE datname=current_database() AND usename='arsnova_publisher_app'
)
SELECT CASE
  WHEN EXISTS (SELECT FROM "Session" WHERE status <> 'FINISHED') THEN 'f'
  WHEN names=replicas THEN 't'
  WHEN names=array_prepend(''::text, replicas) THEN 'probe'
  ELSE 'f'
END
FROM "QuizRunControl", connected
WHERE id=1 AND enabled AND current_database()='arsnova_staging'
 AND replicas=ARRAY['arsnova-publisher-v1:1','arsnova-publisher-v1:2']
 AND EXISTS (SELECT FROM "PublisherProfile" WHERE "activeSlot" IS TRUE AND version = 2);
COMMIT;
"""

# /proc/net/tcp{,6} auf AMD64. Nur reine Loopback-Paare innerhalb desselben
# Containers sind lokal. Verbindungen über den Proxy kommen aus dem Docker-Netz.
SOCKET_CHECK = r"""
const loopback = new Set(["0100007F", "00000000000000000000000001000000", "0000000000000000FFFF00000100007F"]);
function activeConnection(row) {
  const [, local, remote, state] = row.trim().split(/\s+/);
  const [addr, port] = local.split(":");
  if (state !== "01" || ![3001, 3002].includes(parseInt(port, 16))) return false;
  return !(loopback.has(addr) && addr === remote.split(":")[0]);
}
"""
CONNECTIONS = (
    SOCKET_CHECK
    + """
import {readFileSync,existsSync} from "node:fs";
for (const tab of ["/proc/net/tcp", "/proc/net/tcp6"]) {
  if (tab.endsWith("6") && !existsSync(tab)) continue;
  if (readFileSync(tab,"ascii").trim().split("\\n").slice(1).some(activeConnection)) process.exit(1);
}
"""
)
FEEDBACK = """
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
      if(v && JSON.parse(v).sessionBound!==true) process.exit(1);
    }
  } while(n!=="0");
} finally { redis.disconnect(); }
"""


def database_status(postgres):
    return command(
        "docker",
        "exec",
        "-i",
        postgres,
        "psql",
        "-X",
        "-qAt",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        "arsnova_staging",
        "-d",
        "arsnova_staging",
        stdin=IDLE_SQL,
    )


def idle(ids):
    ok = database_status(ids["postgres"])
    if ok == "probe":
        time.sleep(1)
        ok = database_status(ids["postgres"])
    require(ok == "t", "Klasse aktiv oder Profil bzw. Replikate abweichend")
    for service in (*APPS, "yjs-relay"):
        script = CONNECTIONS + (FEEDBACK if service == "app-a" else "")
        command(
            "docker",
            "exec",
            "-i",
            ids[service],
            "node",
            "--input-type=module",
            "-",
            stdin=script,
        )


def public(release):
    sha = release.sha
    # Beide lokalen Zugänge und den externen Namen mit dem echten TLS-Zertifikat prüfen.
    builds = set()
    for prefix in (
        "http://127.0.0.1:3000",
        "http://127.0.0.1:13100",
        "https://arsnova.click",
    ):

        def get(path):
            result = command(
                "curl",
                "-q",
                "--noproxy",
                "*",
                "--resolve",
                "arsnova.click:443:127.0.0.1",
                "--max-time",
                "8",
                "-fsS",
                "-H",
                "Host: arsnova.click",
                "-H",
                "X-Forwarded-Proto: https",
                "-w",
                "\n%{http_code}",
                prefix + path,
            )
            body, status = result.rsplit("\n", 1)
            require(status == "200", "Unerwarteter HTTP-Status")
            return body

        health = json.loads(get("/trpc/health.check"))["result"]["data"]
        profile = json.loads(get("/trpc/publisher.presentation"))["result"]["data"]
        require(
            health["version"] == sha and health["status"] == health["redis"] == "ok",
            "Version oder Health abweichend",
        )
        require(
            profile["version"] == 2
            and profile["branding"]["name"] == "Westermann (Test)"
            and profile["creation"] == "EDITORIAL"
            and profile["editorialAccess"] is True,
            "Falsches Testprofil",
        )
        html = get("/de/publisher/login")
        build = re.search(r'name="arsnova-pwa-build" content="([a-f0-9]{64})"', html)
        require(
            "<app-root" in html
            and build
            and 'name="arsnova-instance-url" content="https://arsnova.click"' in html,
            "Falsche Instanz oder keine Redaktionsansicht",
        )
        builds.add(build[1])
    require(len(builds) == 1, "Frontend-Builds weichen ab")
    require((OLD_BUILD in builds) == (sha == INITIAL_SHA), "Unerwartete PWA-Version")
    for port in (3001, 13101, 443, 13202):
        transport_probe(port)
    print("Web, Profil 2, tRPC und Relay geprüft. PWA", builds.pop())


def transport_probe(port):
    # Kein Weiterleiten und keine TLS-Ausnahme, auch bei der lokalen Probe.
    import base64

    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=6)
    with socket.create_connection(("127.0.0.1", port), timeout=6) as sock:
        try:
            conn.sock = (
                ssl.create_default_context().wrap_socket(sock, server_hostname="arsnova.click")
                if port == 443
                else sock
            )
            headers = {
                "Host": "arsnova.click",
                "Origin": "https://arsnova.click",
                "X-Forwarded-Proto": "https",
            }
            if port != 13202:
                headers.update(
                    {
                        "Connection": "Upgrade",
                        "Upgrade": "websocket",
                        "Sec-WebSocket-Version": "13",
                        "Sec-WebSocket-Key": base64.b64encode(os.urandom(16)).decode(),
                    }
                )
            conn.request("GET", "/trpc-ws" if port == 443 else "/", headers=headers)
            response = conn.getresponse()
            require(response.status == (200 if port == 13202 else 101), "Transportprobe")
        finally:
            conn.close()


def change_env(raw, source, target):
    entries = [
        line
        for line in raw.splitlines(keepends=True)
        if re.match(rb"^\s*(?:export\s+)?STAGING_IMAGE\s*=", line)
    ]
    old = f"STAGING_IMAGE={source.image}\n".encode()
    require(entries == [old], "Keine eindeutige Ausgangsreferenz")
    return b"".join(
        f"STAGING_IMAGE={target.image}\n".encode() if line == old else line
        for line in raw.splitlines(keepends=True)
    )


def read_env():
    path = PRIVATE / "env"
    stat = path.lstat()
    require(
        path.is_file()
        and not path.is_symlink()
        and stat.st_nlink == 1
        and stat.st_uid == os.getuid()
        and stat.st_mode & 0o077 == 0,
        "Unsichere Umgebungsdatei",
    )
    return path.read_bytes()


def persist(expected, replacement):
    with tempfile.NamedTemporaryFile(dir=PRIVATE, delete=False) as tmp:
        path = Path(tmp.name)
        try:
            tmp.write(replacement)
            tmp.flush()
            os.fsync(tmp.fileno())
            require(read_env() == expected, "Umgebung zwischenzeitlich geändert")
            os.replace(path, PRIVATE / "env")
        finally:
            path.unlink(missing_ok=True)


def replace_services(release, previous):
    compose(
        "up",
        "-d",
        "--no-deps",
        "--pull",
        "never",
        "--wait",
        "--wait-timeout",
        "120",
        *CHANGE,
        image=release.image,
        timeout=180,
    )
    current = services(release)
    require(all(current[k] == previous[k] for k in KEEP), "Unbeteiligter Dienst geändert")
    return current


def transition(source, target, edge, ids, raw):
    replacement = change_env(raw, source, target)
    require(
        read_env() == raw and fixed_files() == edge and services(source) == ids, "Ausgangslage geändert"
    )
    idle(ids)
    # Nur das Test-Gateway im bestätigten Wartungsfenster schließen. Die Prüfung
    # dahinter wiederholen, damit eine inzwischen gestartete Klasse erhalten bleibt.
    recovery = "reopen"
    try:
        command("docker", "stop", "-t", "15", edge)
        require(inspect(edge, "State.Running") is False, "Zugang noch offen")
        idle(ids)
        require(read_env() == raw and fixed_files() == edge, "Konfiguration geändert")
        recovery = "restore"
        current = replace_services(target, ids)
        # Sobald neue Nutzer sichtbar sind oder die Zuordnung unklar wird,
        # keine weiteren Container automatisch ersetzen.
        recovery = "stop"
        idle(current)
        require(fixed_files() == edge, "Sperre oder Testzugang geändert")
        recovery = "restore"
        persist(raw, replacement)
    except BaseException:
        require(
            recovery != "stop" and read_env() == raw and fixed_files() == edge,
            "Manuelle Prüfung erforderlich, Testzugang geschlossen lassen",
        )
        if recovery == "restore":
            restored = replace_services(source, ids)
            idle(restored)
        start_gateway(edge, source)
        raise
    # Ab hier können wieder Klassen starten. Kein ungeprüfter Rückwechsel bei HTTP-Fehlern.
    start_gateway(edge, target)


def start_gateway(edge, release):
    command("docker", "start", edge)
    time.sleep(5)
    public(release)


def operate(action):
    require(action in ("activate", "verify", "rollback"), "Unbekannte Aktion")
    target = requested()
    edge = fixed_files()
    require(inspect(edge, "State.Running") is True, "Gateway inaktiv")
    raw = read_env()
    source = deployed(raw)
    if action == "verify":
        require(source == target, "Testziel ist nicht der freigegebene Stand")
    if action == "rollback":
        require(os.environ.get("CLICK_ROLLBACK_FROM") == source.sha, "Rückweg nicht freigegeben")
    print("Laufender Teststand", source.sha, source.image, flush=True)
    change_env(raw, source, target)
    check_config(source.image)
    ids = services(source)
    public(source)
    if source != target:
        require(source.sha != target.sha and source.image != target.image, "Uneindeutiger Wechsel")
        if action == "activate":
            command("docker", "pull", "--platform", "linux/amd64", target.image, timeout=600)
        local_image(target)
        check_config(target.image)
        transition(source, target, edge, ids, raw)
    print("OK", action, target.sha, target.image)


def interrupted(*_):
    raise RuntimeError("Unterbrechung")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("activate", "verify", "rollback"))
    args = parser.parse_args()
    require(
        platform.system() == "Linux"
        and platform.machine() == "x86_64"
        and pwd.getpwuid(os.getuid()).pw_name == "deploy",
        "Nur lokal als deploy auf AMD64",
    )
    require(
        PRIVATE.resolve() == PRIVATE and not (PRIVATE / "edge.lock").is_symlink(),
        "Testpfad",
    )
    with (PRIVATE / "edge.lock").open("rb") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        for sig in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP):
            signal.signal(sig, interrupted)
        operate(args.action)


if __name__ == "__main__":
    try:
        main()
    except RuntimeError as err:
        sys.exit(f"STOP: {err}")
    except Exception as err:
        sys.exit(f"STOP: {type(err).__name__}. Zustand vor dem nächsten Schritt prüfen.")
