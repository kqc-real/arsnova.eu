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
# Nur exakt geprüfte Schema- und Migrationsstände, einschließlich App-Rollback.
PROTECTION = 1
RESTORE = 2
QUIZ_TREE = "afc0eb1cb2ff9a180290451d49b70b3953a2c691"
PROTECTION_TREE = "e2fff5dc6bd9b7da395aa5ef25e70b6179c66367"
# Fest freigegebene Markenrevisionen aus demselben Commit wie die laufende App.
PROFILE_PATH = "deploy/production/profiles/arsnova.click.json"
PROFILES = {
    8: "7febc7f51332eedf2cafe524580eae1d1a6c27ad30cd9766d9d0271e742bbe55",
    9: "ef42667d1a026745092c463b405e11d6af196a2faea05ab3520cd9df5a6f9eca",
    10: "0cb43118dcc523556607605551f173fb5b03ff37d121b082884900c09c97ddb1",
    11: "753bdd18d73b94e7ab0a96ac607ec7a84d488b61369d843987ff7772d16423f0",
    12: "433ceeaef7b163108275eadf6b9162f95af2749ae1e3fb2422755e18f6cc2ee6",
    13: "977537a2723ae15ccbed08c8d0579998e71adcf614618c2cb8b42aeec4cc7a8e",
    14: "2fe9084c9433479aa0a6a5a998080405ced16292a41d8ac0951c8cd8079b127b",
    15: "e2694a59cbeae1b2b2c884183d99de7ed021a1839c1e817c0c09e76d89426ffc",
}
# SHA-256 über die geordneten Zeilen migrationsname|prüfsumme ohne abschließendes LF.
HISTORY_BEFORE = "7c2fcefecc4f78246bda502e61bb226f2100eddf799098695a543a29c37ad786"
HISTORY_AFTER = "9ac6576e3da19116ed67849bb00e73c805a778f4faedc973e52447556799b124"
HISTORY_PROTECTION = "1c86976f59c1d97930eb53f0d7f260ec4fbb2451f216a207f9dcdb47ff416dcc"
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
        return target, 0
    extended = 0
    for path, digest in CONTRACT.items():
        actual = command("git", "rev-parse", f"{target.sha}:{path}", cwd=ORIGINAL)
        if path == "prisma" and actual in (QUIZ_TREE, PROTECTION_TREE):
            extended = RESTORE if actual == QUIZ_TREE else PROTECTION
            continue
        require(
            actual == digest,
            "Testbestand erfordert eine getrennte Datenbankprüfung",
        )
    return target, extended


def deployed(raw):
    refs = re.findall(rb"^STAGING_IMAGE=([^\r\n]+)$", raw, re.MULTILINE)
    require(len(refs) == 1, "Keine eindeutige Testreferenz")
    image = refs[0].decode("ascii")
    require(re.fullmatch(re.escape(REGISTRY) + "[0-9a-f]{64}", image), "Testdigest fehlt")
    variables = json.loads(command("docker", "image", "inspect", "-f", "{{json .Config.Env}}", image))
    versions = [v.split("=", 1)[1] for v in variables if v.startswith("APP_VERSION=")]
    require(len(versions) == 1, "Keine eindeutige App-Version")
    return validate_release(versions[0], image)


def video_manifest(release):
    # Der normale Checkout bleibt auf dem alten Stand. Nur den Ziel-Commit lesen.
    raw = command("git", "show", f"{release.sha}:deploy/videos.json", cwd=ORIGINAL)
    manifest = json.loads(raw)
    require(isinstance(manifest, dict) and manifest, "Leeres Videomanifest")
    for name, digest in manifest.items():
        require(re.fullmatch(r"[a-z-]+/[a-z0-9-]+-v[1-9][0-9]*\.mp4", name)
                and re.fullmatch("[a-f0-9]{64}", digest), "Ungültiges Videomanifest")
    return manifest


def video_directory(manifest):
    key = hashlib.sha256(json.dumps(manifest, sort_keys=True).encode()).hexdigest()
    directory = PRIVATE / ("videos-" + key)
    require(directory.resolve() == directory, "Unerwarteter Videopfad")
    return directory


def check_video_copy(directory, manifest):
    # Auch bei unverändertem Image nur den freigegebenen Bestand akzeptieren.
    require(directory == video_directory(manifest), "Falsche Videokopie")
    expected = {directory / name for name in manifest}
    expected.update({file.parent for file in expected})
    require(set(directory.rglob("*")) == expected, "Unvollständiger oder fremder Videobestand")
    for name, digest in manifest.items():
        dest = directory / name
        require(dest.resolve() == dest and dest.is_file()
                and hashlib.sha256(dest.read_bytes()).hexdigest() == digest,
                f"Testkopie beschädigt: {name}")


def prepare_videos(manifest):
    # Nur die freigegebenen MP4s kopieren. Der Test erhält keinen Mount des Originalarchivs.
    archive = ORIGINAL.parent / "arsnova-videos"
    directory = video_directory(manifest)
    if not directory.exists():
        with tempfile.TemporaryDirectory(dir=PRIVATE) as tmp:
            stage = Path(tmp) / "videos"
            for name, digest in manifest.items():
                source = archive / name
                require(source.resolve() == source and source.is_file(), f"Video fehlt: {name}")
                data = source.read_bytes()
                require(hashlib.sha256(data).hexdigest() == digest, f"Falsches Video: {name}")
                dest = stage / name
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(data)
                dest.chmod(0o644)
                dest.parent.chmod(0o755)
            stage.chmod(0o755)
            stage.rename(directory)
    else:
        check_video_copy(directory, manifest)
    return directory


def video_mount(ids):
    sources = []
    for app in APPS:
        mounts = [m for m in inspect(ids[app], "Mounts") if m["Destination"] == "/app/videos"]
        if not mounts:
            sources.append(None)
            continue
        mount = mounts[0]
        source = Path(mount["Source"])
        require(len(mounts) == 1 and mount["Type"] == "bind" and not mount["RW"]
                and source.parent == PRIVATE and re.fullmatch("videos-[a-f0-9]{64}", source.name)
                and source.resolve() == source and source.is_dir(), "Unerwarteter Video-Mount")
        sources.append(source)
    require(sources[0] == sources[1], "Abweichende Videobestände")
    return sources[0]


def check_videos(ids, manifest):
    # Auch die von jedem Replikat gemeldete Gesamtlänge muss zur geprüften MP4 passen.
    directory = video_directory(manifest)
    sizes = {name: (directory / name).stat().st_size for name in manifest}
    probe = r"""
      for (const [name, size] of Object.entries(JSON.parse(process.argv[1]))) {
        const response = await fetch('http://127.0.0.1:3000/de/assets/videos/' + name,
          {headers:{Range:'bytes=0-15'},signal:AbortSignal.timeout(3000),redirect:'error'});
        if (size <= 16 || response.status !== 206 || response.headers.get('content-type') !== 'video/mp4'
            || response.headers.get('content-range') !== 'bytes 0-15/' + size
            || (await response.arrayBuffer()).byteLength !== 16) process.exit(1);
      }
    """
    for app in APPS:
        command("docker", "exec", ids[app], "node", "--input-type=module", "-e", probe,
                json.dumps(sizes, sort_keys=True))


def compose(*args, videos=None, **kwargs):
    files = [arg for path in FILES for arg in ("-f", path)]
    if videos is not None:
        # Die drei gepinnten Compose-Dateien bleiben unverändert.
        mount = {"type": "bind", "source": str(videos), "target": "/app/videos",
                 "read_only": True, "bind": {"create_host_path": False}}
        files.extend(("-f", "-"))
        kwargs["stdin"] = json.dumps({"services": {app: {"volumes": [mount]} for app in APPS}})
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


def check_config(image, videos=None):
    config = json.loads(compose("config", "--format", "json", image=image, videos=videos))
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
            if videos is not None:
                mounts = [m for m in service.get("volumes", []) if m["target"] == "/app/videos"]
                require(len(mounts) == 1 and mounts[0]["type"] == "bind"
                        and mounts[0]["source"] == str(videos) and mounts[0]["read_only"],
                        "Videokopie nicht schreibgeschützt eingebunden")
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


# Die Readiness öffnet kurz einen unbenannten pg.Client. Nur dann einmal neu prüfen.
# Pro offener Sitzung nur einen Vergleichswert zurückgeben. Keine Codes oder IDs
# ausgeben. Ein neuer Raum, Beitritt oder Phasenwechsel ändert die Menge.
IDLE_SQL = f"""
BEGIN READ ONLY;
SET LOCAL statement_timeout = '5s';
WITH connected AS (
  SELECT array_agg(DISTINCT application_name ORDER BY application_name) AS names FROM pg_stat_activity
  WHERE datname=current_database() AND usename='arsnova_publisher_app'
)
SELECT CASE
  WHEN names=replicas THEN COALESCE((
    SELECT 'open:' || string_agg(encode(sha256(convert_to(json_build_array(
      id, status, "statusChangedAt", "currentQuestion", "currentRound",
      "sessionLifecycleRevision", "participantRevision", "qaRankingRevision"
    )::text, 'UTF8')), 'hex'), ',') FROM "Session" WHERE status <> 'FINISHED'
  ), 't')
  WHEN names=array_prepend(''::text, replicas) THEN 'probe'
  ELSE 'f'
END
FROM "QuizRunControl", connected
WHERE id=1 AND enabled AND current_database()='arsnova_staging'
 AND replicas=ARRAY['arsnova-publisher-v1:1','arsnova-publisher-v1:2']
 AND EXISTS (SELECT FROM "PublisherProfile" WHERE "activeSlot" IS TRUE AND version IN (2, {", ".join(map(str, sorted(PROFILES)))}));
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
# Dieselben Zeitfenster wie presence.ts (auch HTTP) und loadSignal.ts.
# Ausschließlich lesen, insbesondere keine Einträge beim Zählen bereinigen.
ACTIVITY = """
async function recentlyActive(redis, now) {
  if (await redis.zcount("load:countdown:sessions", now - 360000, "+inf")) return true;
  let cursor = "0";
  do {
    const [next, keys] = await redis.scan(cursor, "MATCH", "presence:session:*", "COUNT", 200);
    cursor = next;
    for (const key of keys) {
      if (await redis.zcount(key, now - 180000, "+inf")) return true;
    }
  } while (cursor !== "0");
  return false;
}
"""
FEEDBACK = ACTIVITY + """
import Redis from "ioredis";
const redis=new Redis(process.env.REDIS_URL,{connectTimeout:3000,maxRetriesPerRequest:1,retryStrategy:()=>null});
redis.on("error",()=>{});
try {
  if(checkActivity && await recentlyActive(redis, Date.now())) process.exit(1);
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


def database_status(postgres, sql=IDLE_SQL):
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
        stdin=sql,
    )


def quiz_stage(postgres):
    rows = database_status(postgres, """
BEGIN READ ONLY;
SET LOCAL statement_timeout = '5s';
SELECT CASE
  WHEN NOT EXISTS (SELECT FROM pg_attribute WHERE attrelid='public."PublisherQuiz"'::regclass
                   AND attname='launchOverride' AND NOT attisdropped) THEN 'before'
  WHEN EXISTS (SELECT FROM pg_attribute WHERE attrelid='public."PublisherQuiz"'::regclass
               AND attname='launchOverride' AND NOT attisdropped AND NOT attnotnull
               AND NOT atthasdef AND atttypid='public."PublisherLaunchMode"'::regtype) THEN
    CASE
      WHEN NOT EXISTS (SELECT FROM pg_attribute WHERE attrelid='public."PublisherBookLink"'::regclass
                       AND attname='reservedSourceQuizId' AND NOT attisdropped) THEN 'protection'
      WHEN EXISTS (SELECT FROM pg_attribute WHERE attrelid='public."PublisherBookLink"'::regclass
                   AND attname='reservedSourceQuizId' AND NOT attisdropped AND NOT attnotnull
                   AND NOT atthasdef AND atttypid='uuid'::regtype)
           AND EXISTS (SELECT FROM pg_trigger WHERE tgrelid='public."PublisherBookLink"'::regclass
                       AND tgname='publisher_permanent_book_link' AND tgenabled='O' AND tgtype=31)
           AND EXISTS (SELECT FROM pg_attribute WHERE attrelid='public."PublisherQuiz"'::regclass
                       AND attname='allowGameOptions' AND NOT attisdropped AND attnotnull
                       AND atthasdef AND atttypid='boolean'::regtype)
           THEN 'after'
    END
END WHERE current_database()='arsnova_staging';
SELECT migration_name, CASE WHEN finished_at IS NOT NULL THEN checksum ELSE 'unfinished' END
FROM public._prisma_migrations WHERE rolled_back_at IS NULL ORDER BY migration_name COLLATE "C";
COMMIT;
""")
    state, _, history = rows.partition("\n")
    digest = hashlib.sha256(history.encode()).hexdigest()
    stages = {("before", HISTORY_BEFORE): 0, ("protection", HISTORY_PROTECTION): PROTECTION,
              ("after", HISTORY_AFTER): RESTORE}
    require((state, digest) in stages, "Unbekannte Migrationshistorie oder Quizspalte")
    return stages[(state, digest)]


def migrate_quiz(postgres, image, required):
    if quiz_stage(postgres) >= required:
        return
    config = json.loads(compose("config", "--format", "json", image=image))
    service = config["services"]["migrate"]
    require(
        service["image"] == image
        and service["entrypoint"] == [
            "/app/node_modules/.bin/prisma", "migrate", "deploy", "--schema", "/app/prisma/schema.prisma"
        ]
        and not service.get("command")
        and not service.get("volumes") and not service.get("privileged")
        and re.fullmatch(r"postgresql://arsnova_staging:[A-Za-z0-9_-]+@postgres:5432/arsnova_staging",
                         service["environment"]["DATABASE_URL"]),
        "Unerwartetes Migrationsziel",
    )
    compose("run", "--rm", "-T", "--no-deps", "--pull", "never", "migrate", image=image, timeout=90)
    require(quiz_stage(postgres) == required, "Quizmigration nicht bestätigt")
    print("OK · Testdatenbank auf Schemastand", required)


def idle(ids, allowed_sessions=frozenset()):
    ok = database_status(ids["postgres"])
    if ok == "probe":
        time.sleep(1)
        ok = database_status(ids["postgres"])
    sessions = frozenset()
    if ok != "t":
        require(re.fullmatch(r"open:[0-9a-f]{64}(?:,[0-9a-f]{64})*", ok),
                "Profil, Replikate oder Datenbankantwort abweichend")
        sessions = frozenset(ok.removeprefix("open:").split(","))
        if allowed_sessions is not None:
            require(allowed_sessions, "Dieser Wechsel erfordert geschlossene Sitzungen")
            require(sessions <= allowed_sessions, "Neue oder geänderte Sitzung während des Wechsels")
    for service in (*APPS, "yjs-relay"):
        script = CONNECTIONS
        if service == "app-a":
            script += f"const checkActivity={json.dumps(bool(sessions))};\n" + FEEDBACK
        try:
            command("docker", "exec", "-i", ids[service], "node", "--input-type=module", "-", stdin=script)
        except RuntimeError as err:
            raise RuntimeError(f"{service}: aktive Verbindung, Teilnahme, Countdown, Feedback "
                               "oder fehlgeschlagene Betriebsprüfung") from err
    return sessions


def public(release):
    sha = release.sha
    # Beide lokalen Zugänge und den externen Namen mit dem echten TLS-Zertifikat prüfen.
    builds = set()
    profiles = set()
    expected = None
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
                # Nach dem Öffnen kann der Proxy kurz noch keine Verbindung herstellen.
                "--retry", "3", "--retry-connrefused", "--retry-delay", "1",
                "--retry-max-time", "12",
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
        require(profile["creation"] == "EDITORIAL" and profile["editorialAccess"] is True,
                "Falsches Testprofil")
        if profile["version"] == 2:
            require(profile["branding"]["name"] == "Westermann (Test)", "Falsche Testmarke")
        else:
            if expected is None:
                expected = verified_profile(release, profile["version"])
            require(profile["version"] == expected["version"]
                    and profile.get("editorialMode", "ADVANCED") == expected.get("editorialMode", "ADVANCED")
                    and profile.get("appearance") == expected["appearance"]
                    and profile["branding"] == expected["branding"]
                    and profile.get("liveChannels") == {
                        key: expected["features"].get(key, True) for key in ("qa", "quickFeedback")
                    }, "Abweichendes öffentliches Instanzprofil")
        profiles.add(profile["version"])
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
    require(len(profiles) == 1, "Profilrevisionen weichen ab")
    version = profiles.pop()
    print("Web, Profil", version, "tRPC und Relay geprüft. PWA", builds.pop())
    return version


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


def replace_services(release, previous, videos=None):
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
        videos=videos,
        timeout=180,
    )
    current = services(release)
    require(all(current[k] == previous[k] for k in KEEP), "Unbeteiligter Dienst geändert")
    return current


def close_idle_gateway(edge, ids, raw, allowed_sessions=frozenset()):
    # Hinter dem geschlossenen Zugang auch inzwischen gestartete Klassen erkennen.
    command("docker", "stop", "-t", "15", edge)
    require(inspect(edge, "State.Running") is False, "Zugang noch offen")
    remaining = idle(ids, allowed_sessions)
    require(read_env() == raw and fixed_files() == edge, "Konfiguration geändert")
    return remaining


def transition(source, target, edge, ids, raw, extended, videos, manifest, *, preserve_sessions):
    previous_videos = video_mount(ids)
    replacement = change_env(raw, source, target)
    require(
        read_env() == raw and fixed_files() == edge and services(source) == ids, "Ausgangslage geändert"
    )
    # Nur der erste Blick vor einem kompatiblen App-Update darf den Bestand festlegen.
    sessions = idle(ids, None if preserve_sessions else frozenset())
    if sessions:
        print("App-Update mit offenen Sitzungen ohne Live-Aktivität:", len(sessions), flush=True)
    recovery = "reopen"
    try:
        sessions = close_idle_gateway(edge, ids, raw, sessions)
        if preserve_sessions:
            require(quiz_stage(ids["postgres"]) == extended, "Schemastand geändert")
        elif extended:
            migrate_quiz(ids["postgres"], target.image, extended)
        recovery = "restore"
        current = replace_services(target, ids, videos)
        # Sobald neue Nutzer sichtbar sind oder die Zuordnung unklar wird,
        # keine weiteren Container automatisch ersetzen.
        recovery = "stop"
        idle(current, sessions)
        require(fixed_files() == edge, "Sperre oder Testzugang geändert")
        recovery = "restore"
        require(video_mount(current) == videos, "Videokopie fehlt")
        if videos is not None:
            check_videos(current, manifest)
        persist(raw, replacement)
    except BaseException:
        require(
            recovery != "stop" and read_env() == raw and fixed_files() == edge,
            "Manuelle Prüfung erforderlich, Testzugang geschlossen lassen",
        )
        if recovery == "restore":
            restored = replace_services(source, ids, previous_videos)
            idle(restored, sessions)
        start_gateway(edge, source)
        raise
    # Ab hier können wieder Klassen starten. Kein ungeprüfter Rückwechsel bei HTTP-Fehlern.
    start_gateway(edge, target)


def start_gateway(edge, release):
    command("docker", "start", edge)
    time.sleep(5)
    return public(release)


def profile_path(revision):
    if revision == max(PROFILES):
        return PROFILE_PATH
    return f"deploy/production/profiles/rollback/arsnova.click-{revision}.json"


def verified_profile(release, revision):
    require(revision in PROFILES, "Unbekannte Markenrevision")
    path = profile_path(revision)
    # Beim Prüfen der noch laufenden Vorgängerversion kann deren Vorlage
    # weiterhin am Hauptpfad stehen. Auch dort muss die Prüfsumme stimmen.
    if path != PROFILE_PATH and not command("git", "ls-tree", release.sha, "--", path, cwd=ORIGINAL):
        path = PROFILE_PATH
    data = command("git", "show", f"{release.sha}:{path}", cwd=ORIGINAL)
    require(hashlib.sha256((data + "\n").encode()).hexdigest() == PROFILES[revision],
            "Abweichende Profilvorlage")
    profile = json.loads(data)
    require(profile["version"] == revision and profile["domain"] == "arsnova.click"
            and profile["schemaVersion"] == 2 and profile["creation"] == "EDITORIAL"
            and profile["features"]["editorialAccess"] is True
            and profile["branding"]["name"] == "Westermann"
            and profile["appearance"] == "SCHOOLBOOK", "Falsches Zielprofil")
    return profile


def check_brand_assets(profile):
    design = profile["branding"]["design"]
    paths = {design["favicon"], design["pwa"]["icon192"], design["pwa"]["icon512"],
             design["shareImagePath"], *design["homeBrand"].values()}
    if logo := design.get("report", {}).get("logoPath"):
        paths.add(logo)
    for path in sorted(paths):
        require(re.fullmatch(r"/publisher-assets/[a-z0-9-]+\.png", path), "Falscher Bildpfad")
        for port in (3000, 13100):
            result = command("curl", "-q", "--noproxy", "*", "--max-time", "3", "-fsS",
                             "-H", "Host: arsnova.click", "-H", "X-Forwarded-Proto: https",
                             "-o", "/dev/null", "-w", "%{http_code} %{content_type}",
                             f"http://127.0.0.1:{port}{path}")
            require(result == "200 image/png", "Markenbild fehlt")


def profile_request(container, operation, profile, expected=None):
    request = {"operation": operation, "profile": profile}
    if operation in ("activateIfEnabledLinksUnchanged", "activateIfLinksUnchanged"):
        require(expected in PROFILES and expected != profile["version"], "Falsche Ausgangsrevision")
        request["expectedActiveVersion"] = expected
    return json.loads(command(
        "docker", "exec", "-i", container, "node", "apps/backend/dist/publisherOperator.js",
        stdin=json.dumps(request, ensure_ascii=False, separators=(",", ":")),
    ))


def switch_profile(action, release, ids, profile, edge, raw):
    target = profile["version"]
    require(profile["domain"] == "arsnova.click" and target in PROFILES
            and profile["schemaVersion"] == 2, "Falsches Zielprofil")
    preview = profile_request(ids["app-a"], "preview", profile)
    current = preview["activeVersion"]
    require(preview["domain"] == profile["domain"] and preview["proposedVersion"] == target
            and current in PROFILES, "Unerwartete Profilvorschau")
    automatic = action == "profile-sync"
    fields = [c["field"] for c in preview["changes"]]
    print("Vorschau", current, "→", target, "betroffene freigegebene Quizlinks",
          preview["affectedEnabledLinks"], "insgesamt", preview.get("affectedQuizLinks"),
          "Veröffentlichungen kompatibel", preview.get("publishedQuizzesCompatible"),
          "Quizstarts durch Redaktionszugang gesperrt", preview.get("quizStartsBlockedByEditorialAccess"),
          "Änderungen", fields, flush=True)
    if automatic and current != target and preview["previouslyActivated"] is True:
        print("Bereits verwendete Revision bleibt zurückgenommen:", target)
        return
    require(preview["disableEnabledLinks"] is False
            and type(preview["affectedEnabledLinks"]) is int and preview["affectedEnabledLinks"] == 0,
            "Buchlink-Sperre angekündigt")
    if automatic:
        require(type(preview["affectedQuizLinks"]) is int and preview["affectedQuizLinks"] == 0,
                "Bestehende Quizlinks betroffen, keine automatische Aktivierung")
    require(preview.get("quizStartsBlockedByEditorialAccess") is False,
            "Redaktionszugang für Quizstarts nicht bestätigt, keine Aktivierung")
    require(preview.get("publishedQuizzesCompatible") is True,
            "Quizregeln für veröffentlichte Quizze nicht bestätigt, keine Aktivierung")
    if current == target:
        require(not fields and public(release) == target, "Aktive Revision weicht ab")
        return
    if automatic:
        require(target > current and preview["previouslyActivated"] is False,
                "Keine neue Profilrevision")
    if max(current, target) <= 15:
        # 11 ergänzt das Berichtslogo, 12 die Demo, 13 entfernt den Portallink, 14 vereinfacht die Redaktion.
        # 15 ändert ausschließlich den langen und kurzen App-Namen.
        low, high = sorted((current, target))
        expected_fields = ["branding"] if low < 11 or low < 13 <= high or low < 15 <= high else []
        if low < 14 <= high:
            expected_fields.append("editorialMode")
        if low < 12 <= high:
            expected_fields.append("classroomDemo")
        if low < 10 <= high:
            expected_fields.append("features")
        require(sorted(fields) == sorted(expected_fields), "Unerwartete Profiländerung")
    if action == "profile-preview":
        return
    require(automatic or action == "profile-activate", "Ungültiger Profilauftrag")
    # Nur die geprüften Vorlagen 14 → 15 unterscheiden sich ausschließlich im
    # App-Namen. Wie beim App-Update bleibt jede Live-Aktivität ein Abbruchgrund.
    rename_only = automatic and (current, target) == (14, 15)
    sessions = idle(ids, None if rename_only else frozenset())
    if sessions:
        print("App-Name mit offenen Sitzungen ohne Live-Aktivität:", len(sessions), flush=True)
    try:
        close_idle_gateway(edge, ids, raw, sessions)
        operation = "activateIfLinksUnchanged" if automatic else "activateIfEnabledLinksUnchanged"
        result = profile_request(ids["app-a"], operation, profile, current)
    finally:
        # Der Profilauftrag ersetzt keine Dienste. Auch bei einer inzwischen
        # gestarteten Klasse den unveränderten Zugang wieder öffnen.
        require(read_env() == raw and fixed_files() == edge,
                "Manuelle Prüfung erforderlich, Testzugang geschlossen lassen")
        active = start_gateway(edge, release)
    require(result["version"] == target and active == target, "Profilwechsel nicht bestätigt")
    print("Profilwechsel bestätigt:", current, "→", target)


def operate_profile(action):
    edge = fixed_files()
    require(inspect(edge, "State.Running") is True, "Gateway inaktiv")
    raw = read_env()
    source = deployed(raw)
    if action == "profile-sync":
        require(requested() == (source, RESTORE), "Profilauftrag nur auf dem ausgelieferten Stand")
        revision = max(PROFILES)
    else:
        require(source.sha == os.environ.get("GITHUB_SHA")
                and command("git", "rev-parse", f"{source.sha}:prisma", cwd=ORIGINAL) == QUIZ_TREE,
                "Profilauftrag nur auf dem ausgelieferten Stand")
        value = os.environ.get("PROFILE_REVISION")
        require(value == "current" or value in map(str, PROFILES), "Keine freigegebene Zielrevision")
        revision = max(PROFILES) if value == "current" else int(value)
    profile = verified_profile(source, revision)
    check_config(source.image)
    ids = services(source)
    require(quiz_stage(ids["postgres"]) == RESTORE, "Zielschema fehlt")
    require(public(source) in PROFILES, "Unbekannte Ausgangsrevision")
    if profile["version"] >= 9:
        check_brand_assets(profile)
    require(read_env() == raw and fixed_files() == edge, "Testziel geändert")
    switch_profile(action, source, ids, profile, edge, raw)


def operate(action):
    require(action in ("activate", "verify", "rollback"), "Unbekannte Aktion")
    target, extended = requested()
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
    profile_version = public(source)
    require(extended or profile_version == 2, "Vor Rückkehr zum Altstand Profil 2 wiederherstellen")
    if profile_version >= 9 and source != target:
        # Der Vorgänger kann das neue strikte Profil nicht einlesen.
        # Vor dem App-Rollback zuerst die alte Markenrevision aktivieren.
        verified_profile(target, profile_version)
    stage = quiz_stage(ids["postgres"]) if extended else 0
    if stage < extended:
        require(source != target and action == "activate", "Zielschema fehlt")
        if profile_version != 2:
            require(stage == PROTECTION and extended == RESTORE and
                    command("git", "rev-parse", f"{source.sha}:prisma", cwd=ORIGINAL) == PROTECTION_TREE,
                    "Unerwarteter Ausgangsstand für Buchlinkmigration")
    if source != target:
        require(source.sha != target.sha and source.image != target.image, "Uneindeutiger Wechsel")
        if action == "activate":
            command("docker", "pull", "--platform", "linux/amd64", target.image, timeout=600)
        local_image(target)
        manifest = video_manifest(target) if extended else {}
        videos = prepare_videos(manifest) if manifest else None
        check_config(target.image, videos)
        # Beim Vorwärtswechsel mit bekanntem Schema und beidseitig geprüftem
        # Profil bleiben PostgreSQL und Redis samt Sitzungen unverändert in Betrieb.
        preserve_sessions = (
            action == "activate" and extended == RESTORE and stage == RESTORE and profile_version >= 9
        )
        transition(source, target, edge, ids, raw, extended, videos, manifest,
                   preserve_sessions=preserve_sessions)
    elif extended:
        manifest = video_manifest(target)
        check_video_copy(video_mount(ids), manifest)
        check_videos(ids, manifest)
    print("OK", action, target.sha, target.image)


def interrupted(*_):
    raise RuntimeError("Unterbrechung")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("activate", "verify", "rollback", "profile-preview",
                                          "profile-activate", "profile-sync"))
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
        if args.action.startswith("profile-"):
            operate_profile(args.action)
        else:
            operate(args.action)


if __name__ == "__main__":
    try:
        main()
    except RuntimeError as err:
        sys.exit(f"STOP: {err}")
    except Exception as err:
        sys.exit(f"STOP: {type(err).__name__}. Zustand vor dem nächsten Schritt prüfen.")
