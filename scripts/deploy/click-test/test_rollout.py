"""Lokale Vertragstests ohne Netzwerk, Docker oder Verlagszugang."""

import hashlib
import io
import json
import os
import subprocess
import tempfile
import unittest
from contextlib import ExitStack, redirect_stdout
from pathlib import Path
from unittest.mock import call, patch

import rollout as r

BEFORE = r.Release(r.INITIAL_SHA, r.INITIAL_IMAGE)
TARGET = r.Release("a" * 40, r.REGISTRY + "b" * 64)


def line(release):
    return f"STAGING_IMAGE={release.image}\n".encode()


def profile_change():
    profile = {"domain": "arsnova.click", "version": 9, "schemaVersion": 2}
    preview = {
        "domain": profile["domain"], "proposedVersion": 9, "activeVersion": 8,
        "affectedEnabledLinks": 0, "disableEnabledLinks": False,
        "affectedQuizLinks": 0, "previouslyActivated": False,
        "publishedQuizzesCompatible": True, "quizStartsBlockedByEditorialAccess": False,
        "changes": [{"field": "branding"}],
    }
    return profile, preview


class VideoTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        home = Path(tmp.name).resolve()
        private = home / "test" / ".private"
        private.mkdir(parents=True)
        for key, path in (("ROOT", private.parent), ("PRIVATE", private), ("ORIGINAL", home / "app")):
            ctx = patch.object(r, key, path)
            ctx.start()
            self.addCleanup(ctx.stop)
        self.name = "teaching/selbsteinschaetzung-de-v1.mp4"
        self.source = home / "arsnova-videos" / self.name
        self.source.parent.mkdir(parents=True)
        self.source.write_bytes(bytes(range(256)) * 2)
        self.manifest = {self.name: hashlib.sha256(self.source.read_bytes()).hexdigest()}

    def test_only_approved_files_are_copied_and_rechecked(self):
        self.source.with_suffix(".vtt").write_text("extra")
        directory = r.prepare_videos(self.manifest)
        self.assertEqual(directory.parent, r.PRIVATE)
        clip = directory / self.name
        self.assertEqual(clip.read_bytes(), self.source.read_bytes())
        self.assertFalse(clip.samefile(self.source))
        self.assertFalse(clip.with_suffix(".vtt").exists())
        self.source.unlink()
        self.assertEqual(directory, r.prepare_videos(self.manifest))
        clip.write_bytes(b"other")
        with self.assertRaises(RuntimeError):
            r.prepare_videos(self.manifest)

    def test_bad_path_digest_missing_file_and_symlink_are_rejected(self):
        for name in ("../a-v1.mp4", "teaching/clip.vtt", self.name + "/other"):
            with patch.object(r, "command", return_value=json.dumps({name: "a" * 64})), self.assertRaises(RuntimeError):
                r.video_manifest(TARGET)
        with self.assertRaises(RuntimeError):
            r.prepare_videos({self.name: "a" * 64})
        other = self.source.rename(self.source.with_suffix(".old"))
        with self.assertRaises(RuntimeError):
            r.prepare_videos(self.manifest)
        self.source.symlink_to(other)
        with self.assertRaises(RuntimeError):
            r.prepare_videos(self.manifest)
        self.assertFalse(list(r.PRIVATE.iterdir()))

    def test_compose_mount_and_replicas(self):
        directory = r.prepare_videos(self.manifest)
        with patch.object(r, "command") as run:
            r.compose("up", videos=directory)
            services = json.loads(run.call_args.kwargs["stdin"])["services"]
            self.assertEqual(set(services), set(r.APPS))
            for app in r.APPS:
                self.assertEqual(services[app]["volumes"], [{
                    "type": "bind", "source": str(directory), "target": "/app/videos",
                    "read_only": True, "bind": {"create_host_path": False},
                }])
            ids = {"app-a": "a", "app-b": "b"}
            r.check_videos(ids, self.manifest)
            self.assertEqual([c.args[2] for c in run.call_args_list[1:]], ["a", "b"])
            self.assertEqual(json.loads(run.call_args.args[-1]), {self.name: 512})
        mount = {"Type":"bind","Source":str(directory),"Destination":"/app/videos","RW":False}
        with patch.object(r, "inspect", return_value=[mount]):
            self.assertEqual(r.video_mount(ids), directory)
            with patch.dict(mount, RW=True), self.assertRaises(RuntimeError):
                r.video_mount(ids)
        with patch.object(r, "inspect", side_effect=[[], [mount]]), self.assertRaises(RuntimeError):
            r.video_mount(ids)


class PlanTest(unittest.TestCase):
    def test_ci_verifies_target_and_database_contract(self):
        env = {
            "DEPLOY_SHA": TARGET.sha,
            "DEPLOY_IMAGE": TARGET.image,
            "DEPLOY_SMOKE_URL": "https://arsnova.click",
            "DEPLOY_DIR": str(r.ORIGINAL),
            "DEPLOY_RUN_KEY": "123-1",
            "DEPLOY_DISABLE_PRIVATE_LLM": "true",
            "ARSNOVA_REQUIRED_DEPLOY_ARCH": "amd64",
        }
        with patch.dict(os.environ, env, clear=True):
            with patch.dict(os.environ, DEPLOY_SHA=BEFORE.sha, DEPLOY_IMAGE=BEFORE.image), patch.object(r, "command") as git:
                self.assertEqual(r.requested(), (BEFORE, False))
                git.assert_not_called()
            with patch.object(r, "command", side_effect=r.CONTRACT.values()):
                self.assertEqual(r.requested(), (TARGET, False))
            sql = r.CONTRACT["scripts/deploy/publisher-runs.sql"]
            with patch.object(r, "command", side_effect=[r.QUIZ_TREE, sql]):
                self.assertEqual(r.requested(), (TARGET, r.RESTORE))
            with patch.object(r, "command", side_effect=[r.PROTECTION_TREE, sql]):
                self.assertEqual(r.requested(), (TARGET, r.PROTECTION))
            with patch.object(r, "command", side_effect=[r.QUIZ_TREE, "other"]), self.assertRaises(RuntimeError):
                r.requested()
            with patch.object(r, "command", return_value="unknown"), self.assertRaises(RuntimeError):
                r.requested()
            for field, value in (
                ("DEPLOY_SHA", "main"), ("DEPLOY_IMAGE", "example.org/latest"),
                ("DEPLOY_DISABLE_PRIVATE_LLM", "false"), ("DEPLOY_RUN_KEY", ""),
                ("DEPLOY_SMOKE_URL", "https://arsnova.eu"), ("ARSNOVA_REQUIRED_DEPLOY_ARCH", "arm64"),
            ):
                with self.subTest(field=field), patch.dict(os.environ, {field: value}), self.assertRaises(RuntimeError):
                    r.requested()

    def test_migration_contract_and_profile_match_repository(self):
        root = Path(__file__).resolve().parents[3]
        for version, digest in r.PROFILES.items():
            path = r.profile_path(version)
            raw = (root / path).read_bytes()
            self.assertEqual(hashlib.sha256(raw).hexdigest(), digest)
            with patch.object(r, "command", return_value=raw.decode().strip()) as command:
                self.assertEqual(r.verified_profile(TARGET, version), json.loads(raw))
                command.assert_called_with("git", "show", f"{TARGET.sha}:{path}", cwd=r.ORIGINAL)
            if path != r.PROFILE_PATH:
                # Der laufende Vorgänger hat seine Vorlage noch nicht ins Archiv verschoben.
                with patch.object(r, "command", side_effect=["", raw.decode().strip()]) as command:
                    self.assertEqual(r.verified_profile(TARGET, version), json.loads(raw))
                    command.assert_called_with("git", "show", f"{TARGET.sha}:{r.PROFILE_PATH}", cwd=r.ORIGINAL)
            with patch.object(r, "command", return_value="{}"), self.assertRaises(RuntimeError):
                r.verified_profile(TARGET, version)
        with self.assertRaises(RuntimeError):
            r.verified_profile(TARGET, 7)
        versions = sorted((root / "prisma/migrations").glob("*/migration.sql"))
        lines = [p.parent.name + "|" + hashlib.sha256(p.read_bytes()).hexdigest() for p in versions]
        self.assertEqual(versions[-1].parent.name, "20261231090000_publisher_game_options")
        for state, history, ready in (("before", lines[:-3], 0), ("protection", lines[:-2], r.PROTECTION), ("after", lines, r.RESTORE)):
            with patch.object(r, "database_status", return_value="\n".join([state, *history])):
                self.assertEqual(r.quiz_stage("db"), ready)
        for invalid in (["before", *lines], ["after", *lines[:-1]], ["after", *lines, "unknown"]):
            with patch.object(r, "database_status", return_value="\n".join(invalid)), self.assertRaises(RuntimeError):
                r.quiz_stage("db")

    def test_only_migrate_matching_staging_target_once(self):
        service = {
            "image": TARGET.image,
            "entrypoint": ["/app/node_modules/.bin/prisma", "migrate", "deploy", "--schema", "/app/prisma/schema.prisma"],
            "environment": {"DATABASE_URL": "postgresql://arsnova_staging:test@postgres:5432/arsnova_staging"},
        }
        cfg = {"services": {"migrate": service}}
        with patch.object(r, "quiz_stage", side_effect=[r.PROTECTION, r.RESTORE, r.RESTORE]), patch.object(
            r, "compose", return_value=json.dumps(cfg)
        ) as compose:
            r.migrate_quiz("db", TARGET.image, r.RESTORE)
            compose.assert_called_with("run", "--rm", "-T", "--no-deps", "--pull", "never", "migrate",
                                       image=TARGET.image, timeout=90)
            compose.reset_mock()
            r.migrate_quiz("db", TARGET.image, r.RESTORE)
            compose.assert_not_called()
        service["environment"]["DATABASE_URL"] = "postgresql://other:test@postgres:5432/production"
        with patch.object(r, "quiz_stage", return_value=False), patch.object(
            r, "compose", return_value=json.dumps(cfg)
        ) as compose, self.assertRaises(RuntimeError):
            r.migrate_quiz("db", TARGET.image, r.RESTORE)
        self.assertEqual(compose.call_count, 1)

    def test_brand_images_on_both_replicas(self):
        profile = json.loads((Path(__file__).resolve().parents[3] / r.profile_path(9)).read_bytes())
        with patch.object(r, "command", return_value="200 image/png") as command:
            r.check_brand_assets(profile)
            urls = {c.args[-1] for c in command.call_args_list}
            self.assertEqual(urls, {
                f"http://127.0.0.1:{port}/publisher-assets/westermann-{suffix}.png"
                for port in (3000, 13100) for suffix in ("grau", "weiss", "192", "512", "favicon")
            })
        with patch.object(r, "command", side_effect=["200 image/png", "200 text/html"]), self.assertRaises(RuntimeError):
            r.check_brand_assets(profile)

    def test_report_logo_on_both_replicas(self):
        profile = json.loads((Path(__file__).resolve().parents[3] / r.profile_path(11)).read_bytes())
        report = profile["branding"]["design"]["report"]
        self.assertEqual(report["logoPath"], "/publisher-assets/westermann-192.png")
        report["logoPath"] = "/publisher-assets/report.png"
        with patch.object(r, "command", return_value="200 image/png") as command:
            r.check_brand_assets(profile)
            urls = {c.args[-1] for c in command.call_args_list}
            for port in (3000, 13100):
                self.assertIn(f"http://127.0.0.1:{port}/publisher-assets/report.png", urls)

    def test_quiz_only_preview_and_return(self):
        self.assertIn("version IN (2, " + ", ".join(map(str, sorted(r.PROFILES))) + ")", r.IDLE_SQL)
        for current, target in [
            (9, 10), (10, 9), (9, 11), (11, 9), (10, 11), (11, 10),
            (11, 12), (12, 11), (10, 12), (12, 9), (12, 13), (13, 12),
            (11, 13), (13, 11), (9, 13), (13, 10), (13, 14), (14, 13), (11, 14), (14, 11),
            (14, 15), (15, 14), (13, 15), (15, 13), (11, 15), (15, 11),
        ]:
            profile, preview = profile_change()
            profile["version"] = preview["proposedVersion"] = target
            preview["activeVersion"] = current
            if min(current, target) < 12 <= max(current, target):
                if {current, target} == {11, 12}:
                    preview["changes"].clear()
                preview["changes"].append({"field": "classroomDemo"})
            if min(current, target) < 14 <= max(current, target):
                if {current, target} == {13, 14}:
                    preview["changes"].clear()
                preview["changes"].append({"field": "editorialMode"})
            if 9 in (current, target):
                preview["changes"].append({"field": "features"})
            with patch.object(r, "profile_request", return_value=preview):
                r.switch_profile("profile-preview", TARGET, {"app-a": "a"}, profile, "edge", b"")
                for bad in ("startProtection", "quizRules", "results"):
                    preview["changes"][-1]["field"] = bad
                    with self.assertRaises(RuntimeError):
                        r.switch_profile("profile-preview", TARGET, {"app-a": "a"}, profile, "edge", b"")

    def test_profile_requires_clean_preview_and_live_revision(self):
        profile, preview = profile_change()
        ids = {"app-a": "a"}
        with patch.object(r, "profile_request", return_value=preview) as op:
            r.switch_profile("profile-preview", TARGET, ids, profile, "gateway-id", line(TARGET))
            op.assert_called_once_with("a", "preview", profile)
        for bad in (
            {"activeVersion": 2}, {"proposedVersion": 8}, {"affectedEnabledLinks": 1},
            {"disableEnabledLinks": True}, {"changes": []},
            {"changes": [*preview["changes"], {"field": "startProtection"}]},
        ):
            with patch.object(r, "profile_request", return_value={**preview, **bad}) as op, self.assertRaises(RuntimeError):
                r.switch_profile("profile-activate", TARGET, ids, profile, "gateway-id", line(TARGET))
            op.assert_called_once_with("a", "preview", profile)
        done = {**preview, "activeVersion": 9, "changes": []}
        with patch.object(r, "profile_request", return_value=done) as op, patch.object(r, "public", return_value=9):
            r.switch_profile("profile-activate", TARGET, ids, profile, "gateway-id", line(TARGET))
            op.assert_called_once_with("a", "preview", profile)

    def test_existing_release_requires_unique_immutable_reference(self):
        for release in (BEFORE, TARGET):
            with patch.object(r, "command", return_value=json.dumps(["APP_VERSION=" + release.sha])):
                self.assertEqual(r.deployed(line(release)), release)
        for raw in (b"", line(TARGET) * 2, b"STAGING_IMAGE=example:latest\\n"):
            with self.assertRaises(RuntimeError):
                r.deployed(raw)
        with patch.object(r, "command", return_value=json.dumps(["APP_VERSION=" + BEFORE.sha])):
            with self.assertRaises(RuntimeError):
                r.deployed(line(TARGET))

    def test_digest_and_env_round_trip(self):
        for ref in (BEFORE.image, TARGET.image):
            self.assertRegex(ref, r"^ghcr\.io/kqc-real/arsnova\.eu@sha256:[0-9a-f]{64}$")
        self.assertNotEqual(BEFORE.image, TARGET.image)
        original = b"RUNS=true\n" + line(BEFORE) + b"OTHER=untouched\n"
        changed = r.change_env(original, BEFORE, TARGET)
        self.assertEqual(changed, original.replace(line(BEFORE), line(TARGET)))
        self.assertEqual(r.change_env(changed, TARGET, BEFORE), original)
        for bad in [
            b"",
            line(TARGET),
            original * 2,
            original + b"export STAGING_IMAGE=x\n",
        ]:
            with self.assertRaises(RuntimeError):
                r.change_env(bad, BEFORE, TARGET)

    def test_atomic_save_and_concurrent_edit(self):
        with (
            tempfile.TemporaryDirectory() as tmp,
            patch.object(r, "PRIVATE", Path(tmp)),
        ):
            env = Path(tmp) / "env"
            env.write_bytes(line(BEFORE))
            env.chmod(0o600)
            r.persist(line(BEFORE), line(TARGET))
            self.assertEqual(env.stat().st_mode & 0o777, 0o600)
            with self.assertRaises(RuntimeError):
                r.persist(line(BEFORE), b"wrong")
            self.assertEqual(env.read_bytes(), line(TARGET))
            self.assertEqual(list(Path(tmp).iterdir()), [env])

    def test_only_local_amd64_reference_with_correct_version(self):
        for arch, name, version, valid in [
            ("linux/amd64", TARGET, TARGET, True),
            ("linux/arm64", TARGET, TARGET, False),
            ("linux/amd64", BEFORE, TARGET, False),
            ("linux/amd64", TARGET, BEFORE, False),
        ]:
            with patch.object(
                r,
                "command",
                side_effect=[
                    f"{arch} id " + json.dumps([name.image]),
                    json.dumps(["APP_VERSION=" + version.sha]),
                ],
            ):
                if valid:
                    self.assertEqual(r.local_image(TARGET), "id")
                else:
                    with self.assertRaises(RuntimeError):
                        r.local_image(TARGET)

    def test_config_disallows_external_volume_and_migration_entrypoint(self):
        image = BEFORE.image
        config = {
            "name": r.PROJECT,
            "networks": {"default": {"internal": True}},
            "volumes": {"pg": {"name": r.PROJECT + "_pg"}},
            "services": {name: {"image": image, "read_only": True} for name in r.CHANGE},
        }
        for name in r.APPS:
            url = "postgresql://arsnova_publisher_app:test@postgres:5432/arsnova_staging"
            config["services"][name].update(
                {
                    "entrypoint": ["node", "apps/backend/dist/index.js"],
                    "environment": {
                        "DATABASE_URL": url,
                        "PUBLISHER_RUNS_DATABASE_URL": url,
                        "PUBLIC_FRONTEND_URL": "https://arsnova.click",
                        "PUBLISHER_RUNS_ENABLED": "true",
                        "OPEN_WEIGHT_LLM_ENABLED": "false",
                        "INSTANCE_CREATE_SECRET": "test",
                        "REDIS_URL": "redis://:test@redis:6379",
                    },
                }
            )
        with patch.object(r, "compose", side_effect=lambda *a, **k: json.dumps(config)):
            r.check_config(image)
            with patch.dict(config["volumes"]["pg"], external=True), self.assertRaises(RuntimeError):
                r.check_config(image)
            with (
                patch.dict(config["services"]["app-b"], entrypoint=["migrate"]),
                self.assertRaises(RuntimeError),
            ):
                r.check_config(image)
            with (
                patch.dict(
                    config["services"]["app-a"]["environment"], PUBLIC_FRONTEND_URL="https://arsnova.eu"
                ),
                self.assertRaises(RuntimeError),
            ):
                r.check_config(image)

    def test_active_class_refuses_change(self):
        with patch.object(r, "command", return_value="f") as cmd:
            with self.assertRaises(RuntimeError):
                r.idle({"postgres": "db"})
            self.assertEqual(cmd.call_count, 1)
            self.assertIn("BEGIN READ ONLY", cmd.call_args.kwargs["stdin"])

    def test_open_session_requires_compatible_release_and_all_connection_checks(self):
        ids = {key: key for key in ("postgres", *r.APPS, "yjs-relay")}
        first, second = "a" * 64, "b" * 64
        with (patch.object(r, "database_status") as status, patch.object(r, "command") as command,
              patch.object(r.time, "sleep")):
            status.return_value = "open:" + first
            with self.assertRaisesRegex(RuntimeError, "geschlossene Sitzungen"):
                r.idle(ids)
            command.assert_not_called()
            status.side_effect = ["probe", "open:" + first + "," + second]
            baseline = r.idle(ids, None)
            self.assertEqual(baseline, {first, second})
            self.assertEqual([c.args[3] for c in command.call_args_list], [*r.APPS, "yjs-relay"])
            self.assertIn(r.FEEDBACK, command.call_args_list[0].kwargs["stdin"])
            self.assertIn("const checkActivity=true", command.call_args_list[0].kwargs["stdin"])
            self.assertTrue(all(r.CONNECTIONS in c.kwargs["stdin"] for c in command.call_args_list))
            status.side_effect = None
            self.assertEqual(r.idle(ids, baseline), {first})  # zweite Sitzung abgelaufen
            command.side_effect = RuntimeError("busy")
            with self.assertRaisesRegex(RuntimeError, "aktive Verbindung"):
                r.idle(ids, baseline)
            command.reset_mock()
            for value in ("f", "", "open:", "open:garbage", "open:" + first + ",", "probe"):
                with self.subTest(value=value), self.assertRaises(RuntimeError):
                    status.return_value = value
                    r.idle(ids, None)
            command.assert_not_called()

    def test_http_presence_and_countdown_block_until_expiry(self):
        subprocess.run(
            ["node", "--input-type=module", "-"],
            input=r.ACTIVITY + """
import assert from "node:assert/strict";
const now = 1000000;
const signals = new Map();
const redis = {
  async scan(cursor, ...args) {
    assert.deepEqual(args, ["MATCH", "presence:session:*", "COUNT", 200]);
    return cursor === "0" ? ["1", []] : ["0", ["presence:session:one"]];
  },
  async zcount(key, cutoff, max) {
    assert.equal(max, "+inf");
    return Number(signals.get(key) >= cutoff);
  },
};
for (const [key, window] of [["presence:session:one", 180000], ["load:countdown:sessions", 360000]]) {
  signals.set(key, now - window + 1);
  assert.equal(await recentlyActive(redis, now), true);
  assert.equal(await recentlyActive(redis, now + 2), false);
  signals.clear();
}
await assert.rejects(recentlyActive({...redis, scan: async () => { throw Error("offline"); }}, now));
""",
            text=True,
            check=True,
        )

    def test_loopback_readiness_and_external_connections(self):
        # Exakt die JavaScript-Prüfung aus dem Container auf Linux-Socketzeilen ausführen.
        subprocess.run(
            ["node", "--input-type=module", "-"],
            input=r.SOCKET_CHECK
            + """
import assert from "node:assert/strict";
for (const port of ["0BB9", "0BBA"]) {
  for (const ip of ["0100007F", "00000000000000000000000001000000", "0000000000000000FFFF00000100007F"]) {
    assert.equal(activeConnection("1: " + ip + ":" + port + " " + ip + ":BB00 01"), false);
  }
  const proxy = "2: 030012AC:" + port + " 040012AC:BB00 ";
  assert.equal(activeConnection(proxy + "01"), true);
  assert.equal(activeConnection(proxy + "06"), false);
  assert.equal(activeConnection("3: 0100007F:" + port + " 040012AC:BB00 01"), true);
  assert.equal(activeConnection("4: 030012AC:" + port + " 0100007F:BB00 01"), true);
}
assert.equal(activeConnection("5: 030012AC:0BB8 040012AC:BB00 01"), false);
""",
            text=True,
            check=True,
        )

    def test_database_probe_must_disappear_before_switch(self):
        ids = {key: key for key in ("postgres", *r.APPS, "yjs-relay")}
        for result in ("t", "f", "probe", ""):
            with (
                self.subTest(result=result),
                patch.object(r, "database_status", side_effect=["probe", result]) as status,
                patch.object(r.time, "sleep"),
                patch.object(r, "command") as command,
            ):
                if result == "t":
                    r.idle(ids)
                    self.assertEqual(command.call_count, 3)
                else:
                    with self.assertRaises(RuntimeError):
                        r.idle(ids)
                    command.assert_not_called()
                self.assertEqual(status.call_count, 2)

    def test_shared_network_or_volume_fails(self):
        for volume, network, valid in [
            ("other", "other", True),
            ("shared", "other", False),
            ("other", "shared", False),
        ]:
            with patch.object(
                r,
                "inspect",
                side_effect=[
                    [{"Type": "volume", "Source": "shared"}],
                    {"a": {"NetworkID": "shared"}},
                    [{"Type": "volume", "Source": volume}],
                    {"b": {"NetworkID": network}},
                ],
            ):
                if valid:
                    r.isolated("postgres", "cid")
                else:
                    with self.assertRaises(RuntimeError):
                        r.isolated("postgres", "cid")

    @patch.object(r, "verified_profile")
    def test_public_checks_both_replicas_and_https(self, template):
        def data(payload):
            return json.dumps({"result": {"data": payload}}) + "\n200"

        health = data({"version": TARGET.sha, "status": "ok", "redis": "ok"})
        profile = data(
            {
                "version": 2,
                "branding": {"name": "Westermann (Test)"},
                "creation": "EDITORIAL",
                "editorialAccess": True,
            }
        )
        html = (
            '<app-root><meta name="arsnova-instance-url" content="https://arsnova.click">'
            '<meta name="arsnova-pwa-build" content="' + "a" * 64 + '">\n200'
        )
        responses = {}
        templates = {}
        template.side_effect = lambda release, version: templates[version]
        for version in r.PROFILES:
            path = r.profile_path(version)
            info = json.loads((Path(__file__).resolve().parents[3] / path).read_bytes())
            templates[version] = info
            info.update(editorialAccess=True, liveChannels={key: info["features"].get(key, True) for key in ("qa", "quickFeedback")})
            responses[version] = [health, data(info), html]
            with patch.object(r, "command", side_effect=responses[version] * 3), patch.object(r, "transport_probe"):
                self.assertEqual(r.public(TARGET), version)
        for wrong in (responses[8], [health, responses[9][1].replace("#007289", "#000000"), html]):
            with (
                patch.object(r, "command", side_effect=responses[9] * 2 + wrong),
                patch.object(r, "transport_probe"),
                self.assertRaises(RuntimeError),
            ):
                r.public(TARGET)
        for wrong in ('"presetSwitcher": false', '"quickFeedback": false', '"themeSwitcher": true'):
            response = responses[10][1].replace(wrong, wrong.replace("false", "true") if "false" in wrong else wrong.replace("true", "false"))
            with patch.object(r, "command", side_effect=[health, response, html] * 3), patch.object(r, "transport_probe"), self.assertRaises(RuntimeError):
                r.public(TARGET)
        wrong_mode = responses[14][1].replace('"editorialMode": "SIMPLE"', '"editorialMode": "ADVANCED"')
        with patch.object(r, "command", side_effect=[health, wrong_mode, html] * 3), self.assertRaisesRegex(RuntimeError, "Instanzprofil"):
            r.public(TARGET)
        wrong_logo = json.loads(json.dumps(templates[11]))
        wrong_logo["branding"]["design"]["report"]["logoPath"] = "/publisher-assets/buch-192.png"
        with patch.object(r, "command", side_effect=[health, data(wrong_logo), html] * 3), self.assertRaisesRegex(RuntimeError, "Instanzprofil"):
            r.public(TARGET)
        trio = [health, profile, html]
        with (
            patch.object(r, "command", side_effect=trio * 3),
            patch.object(r, "transport_probe") as transport,
        ):
            r.public(TARGET)
            self.assertEqual([c.args[0] for c in transport.call_args_list], [3001, 13101, 443, 13202])
        for bad in (
            [health, profile, html.replace("a" * 64, "b" * 64)],
            [health.replace(TARGET.sha, BEFORE.sha), profile, html],
            [health, profile, html.replace("arsnova.click", "arsnova.eu")],
            [health, profile, html.replace("200", "302")],
            [health, profile, html.replace("a" * 64, r.OLD_BUILD)],
        ):
            with (
                patch.object(r, "command", side_effect=trio * 2 + bad),
                patch.object(r, "transport_probe"),
            ):
                with self.assertRaises(RuntimeError):
                    r.public(TARGET)

    def test_stale_frontend_with_new_backend_fails(self):
        health = {"version": TARGET.sha, "status": "ok", "redis": "ok"}
        profile = {
            "version": 2,
            "branding": {"name": "Westermann (Test)"},
            "creation": "EDITORIAL",
            "editorialAccess": True,
        }
        responses = [json.dumps({"result": {"data": obj}}) + "\n200" for obj in [health, profile]]
        responses.append(
            '<app-root><meta name="arsnova-instance-url" content="https://arsnova.click">'
            '<meta name="arsnova-pwa-build" content="' + r.OLD_BUILD + '">\n200'
        )
        with patch.object(r, "command", side_effect=responses * 3), patch.object(r, "transport_probe"):
            with self.assertRaisesRegex(RuntimeError, "PWA-Version"):
                r.public(TARGET)

    def test_only_four_services_without_pull_or_dependencies(self):
        ids = {s: s for s in r.KEEP}
        with (
            patch.object(r, "compose") as compose,
            patch.object(r, "idle"),
            patch.object(r, "services", return_value=ids),
        ):
            r.replace_services(TARGET, ids)
            compose.assert_called_once_with(
                "up",
                "-d",
                "--no-deps",
                "--pull",
                "never",
                "--wait",
                "--wait-timeout",
                "120",
                "pdf-worker",
                "yjs-relay",
                "app-a",
                "app-b",
                image=TARGET.image,
                videos=None,
                timeout=180,
            )


class SwitchTest(unittest.TestCase):
    def setUp(self):
        ctx = ExitStack()
        self.addCleanup(ctx.close)
        ctx.enter_context(redirect_stdout(io.StringIO()))
        ctx.enter_context(patch.dict(os.environ, {"CLICK_ROLLBACK_FROM": ""}))
        self.requested = ctx.enter_context(patch.object(r, "requested", return_value=(TARGET, False)))
        self.deployed = ctx.enter_context(patch.object(r, "deployed", return_value=BEFORE))
        self.real_idle = r.idle
        self.prepare_copy = r.prepare_videos
        for name in (
            "local_image",
            "services",
            "idle",
            "command",
            "public",
            "persist",
            "replace_services",
            "video_manifest",
            "prepare_videos",
            "video_mount",
            "check_videos",
            "read_env",
            "check_config",
            "fixed_files",
            "inspect",
        ):
            setattr(self, name, ctx.enter_context(patch.object(r, name)))
        self.video_mount.return_value = None
        self.fixed_files.return_value = "gateway-id"
        self.public.return_value = 2
        self.services.return_value = {"app-a": "a", "postgres": "db"}
        self.read_env.return_value = line(BEFORE)
        self.inspect.side_effect = [True, False]
        ctx.enter_context(patch.object(r.time, "sleep"))

    def run_approved(self, action="activate"):
        if action == "rollback":
            self.deployed.return_value = TARGET
            self.requested.return_value = (BEFORE, False)
            os.environ["CLICK_ROLLBACK_FROM"] = TARGET.sha
        r.operate(action)

    def test_retry_checks_live_target_without_replacing_containers(self):
        self.deployed.return_value = TARGET
        self.read_env.return_value = line(TARGET)
        r.operate("activate")
        self.public.assert_called_once_with(TARGET)
        self.command.assert_not_called()
        self.persist.assert_not_called()
        self.replace_services.assert_not_called()

    def test_verify_never_activates_a_missing_release(self):
        with self.assertRaises(RuntimeError):
            r.operate("verify")
        self.command.assert_not_called()
        self.replace_services.assert_not_called()

    def test_no_implicit_or_reverse_permission(self):
        self.inspect.side_effect = None
        self.inspect.return_value = True
        for value in ("", "yes", TARGET.sha):
            os.environ["CLICK_ROLLBACK_FROM"] = value
            with self.assertRaises(RuntimeError):
                r.operate("rollback")
        self.command.assert_not_called()
        self.replace_services.assert_not_called()

    def test_gateway_change_stops_before_outage(self):
        self.fixed_files.side_effect = ["gateway-id", "other"]
        with self.assertRaises(RuntimeError):
            self.run_approved()
        self.command.assert_called_once_with("docker", "pull", "--platform", "linux/amd64", TARGET.image, timeout=600)
        self.replace_services.assert_not_called()

    def test_missing_local_image_before_outage(self):
        self.local_image.side_effect = RuntimeError("digest")
        with self.assertRaises(RuntimeError):
            self.run_approved()
        self.command.assert_called_once_with("docker", "pull", "--platform", "linux/amd64", TARGET.image, timeout=600)

    def test_rejection_before_outage(self):
        self.idle.side_effect = RuntimeError("busy")
        with self.assertRaises(RuntimeError):
            self.run_approved()
        self.command.assert_called_once_with("docker", "pull", "--platform", "linux/amd64", TARGET.image, timeout=600)
        self.replace_services.assert_not_called()

    def test_profile_activation_only_behind_closed_gateway(self):
        self.idle.return_value = frozenset()
        profile, preview = profile_change()
        ids = self.services.return_value
        self.read_env.return_value = line(TARGET)
        self.inspect.side_effect = [False]
        self.public.return_value = 9
        self.command.side_effect = [json.dumps(preview), "", '{"version":9}', ""]
        r.switch_profile("profile-activate", TARGET, ids, profile, "gateway-id", line(TARGET))
        self.assertEqual(self.idle.call_args_list, [call(ids, frozenset())] * 2)
        self.assertEqual(self.command.call_args_list[1], call("docker", "stop", "-t", "15", "gateway-id"))
        self.inspect.assert_called_once_with("gateway-id", "State.Running")
        self.assertEqual(json.loads(self.command.call_args_list[2].kwargs["stdin"]),
                         {"operation": "activateIfEnabledLinksUnchanged", "profile": profile, "expectedActiveVersion": 8})
        self.command.assert_called_with("docker", "start", "gateway-id")
        self.public.assert_called_once_with(TARGET)

    def test_manual_preview_and_activation_report_incompatible_publications_before_outage(self):
        profile, preview = profile_change()
        revision = max(r.PROFILES) + 1
        profile["version"] = preview["proposedVersion"] = revision
        preview.update(activeVersion=revision - 1, publishedQuizzesCompatible=False,
                       changes=[{"field": "quizRules"}])
        for action in ("profile-preview", "profile-activate"):
            output = io.StringIO()
            with (self.subTest(action=action), redirect_stdout(output),
                  patch.dict(r.PROFILES, {revision: "digest"}),
                  patch.object(r, "profile_request", return_value=preview) as op,
                  self.assertRaisesRegex(RuntimeError, "Quizregeln")):
                r.switch_profile(action, TARGET, self.services.return_value, profile, "gateway-id", line(TARGET))
            op.assert_called_once_with("a", "preview", profile)
            self.assertIn("Veröffentlichungen kompatibel False", output.getvalue())
        self.idle.assert_not_called()
        self.command.assert_not_called()

    def test_sync_uses_deployed_release_and_activates_new_revision_only_after_preview(self):
        self.deployed.return_value = TARGET
        self.read_env.return_value = line(TARGET)
        self.requested.return_value = (TARGET, r.RESTORE)
        revision = max(r.PROFILES) + 1
        profile, preview = profile_change()
        profile["version"] = preview["proposedVersion"] = revision
        preview["activeVersion"] = revision - 1
        preview["changes"] = [{"field": "quizRules"}]
        self.public.side_effect = [revision - 1, revision]
        self.command.side_effect = [json.dumps(preview), "", json.dumps({"version": revision}), ""]
        with (
            patch.dict(r.PROFILES, {revision: "digest"}),
            patch.object(r, "quiz_stage", return_value=r.RESTORE),
            patch.object(r, "verified_profile", return_value=profile) as template,
            patch.object(r, "check_brand_assets") as assets,
        ):
            r.operate_profile("profile-sync")
        template.assert_called_once_with(TARGET, revision)
        assets.assert_called_once_with(profile)
        self.assertEqual(self.public.call_args_list, [call(TARGET), call(TARGET)])
        self.assertEqual(self.idle.call_count, 2)
        calls = self.command.call_args_list
        self.assertEqual(json.loads(calls[0].kwargs["stdin"]), {"operation": "preview", "profile": profile})
        self.assertEqual(calls[1], call("docker", "stop", "-t", "15", "gateway-id"))
        self.assertEqual(json.loads(calls[2].kwargs["stdin"]), {
            "operation": "activateIfLinksUnchanged", "profile": profile,
            "expectedActiveVersion": revision - 1,
        })
        self.assertEqual(calls[3], call("docker", "start", "gateway-id"))

    def test_sync_rejects_wrong_image_or_schema_before_profile_access(self):
        self.deployed.return_value = TARGET
        for requested in [(BEFORE, r.RESTORE), (TARGET, r.PROTECTION),
                          (r.Release(TARGET.sha, BEFORE.image), r.RESTORE)]:
            self.inspect.side_effect = [True]
            self.requested.return_value = requested
            with self.assertRaisesRegex(RuntimeError, "ausgelieferten Stand"):
                r.operate_profile("profile-sync")
        self.command.assert_not_called()
        self.idle.assert_not_called()

    def test_sync_does_not_close_gateway_for_link_impact_missing_evidence_or_stale_revision(self):
        profile, preview = profile_change()
        for change in (
            {"affectedEnabledLinks": 1}, {"disableEnabledLinks": True},
            {"affectedQuizLinks": 1}, {"affectedQuizLinks": False},
            {"publishedQuizzesCompatible": False}, {"publishedQuizzesCompatible": None},
            {"quizStartsBlockedByEditorialAccess": True}, {"quizStartsBlockedByEditorialAccess": None},
            {"affectedEnabledLinks": False}, {"previouslyActivated": None},
            {"activeVersion": 10}, {"domain": "arsnova.eu"}, {"proposedVersion": 10},
        ):
            with (self.subTest(change=change),
                  patch.object(r, "profile_request", return_value={**preview, **change}) as op,
                  self.assertRaises(RuntimeError)):
                r.switch_profile("profile-sync", TARGET, self.services.return_value, profile, "gateway-id", line(TARGET))
            op.assert_called_once_with("a", "preview", profile)
        self.idle.assert_not_called()
        self.command.assert_not_called()

    def test_sync_leaves_current_or_deliberately_rolled_back_profile_untouched(self):
        profile, preview = profile_change()
        for current in (9, 8):
            self.public.return_value = current
            preview.update(activeVersion=current, previouslyActivated=True,
                           changes=[] if current == 9 else [{"field": "branding"}])
            with patch.object(r, "profile_request", return_value=preview) as op:
                r.switch_profile("profile-sync", TARGET, self.services.return_value, profile, "gateway-id", line(TARGET))
            op.assert_called_once_with("a", "preview", profile)
        self.idle.assert_not_called()
        self.command.assert_not_called()

    def test_sync_link_conflict_reopens_gateway_without_retry(self):
        profile, preview = profile_change()
        self.read_env.return_value = line(TARGET)
        self.inspect.side_effect = [False]
        self.public.return_value = 8
        with (patch.object(r, "profile_request", side_effect=[preview, RuntimeError("link changed")]) as op,
              self.assertRaisesRegex(RuntimeError, "link changed")):
            r.switch_profile("profile-sync", TARGET, self.services.return_value, profile, "gateway-id", line(TARGET))
        self.assertEqual(op.call_args_list, [call("a", "preview", profile),
                                            call("a", "activateIfLinksUnchanged", profile, 8)])
        self.command.assert_called_with("docker", "start", "gateway-id")
        self.public.assert_called_once_with(TARGET)

    def test_report_logo_sync_and_manual_rollback_require_clean_links(self):
        for current, target, action, operation in (
            (10, 11, "profile-sync", "activateIfLinksUnchanged"),
            (11, 10, "profile-activate", "activateIfEnabledLinksUnchanged"),
        ):
            profile = json.loads((Path(__file__).resolve().parents[3] / r.profile_path(target)).read_bytes())
            _, preview = profile_change()
            preview.update(activeVersion=current, proposedVersion=target, previouslyActivated=target == 10)
            ids = self.services.return_value
            self.read_env.return_value = line(TARGET)
            self.inspect.side_effect = [False]
            self.public.return_value = target
            self.command.reset_mock()
            rejected = [{"affectedEnabledLinks": 1}, {"changes": [{"field": "features"}]}]
            if action == "profile-sync":
                rejected.append({"affectedQuizLinks": 1})
            for bad in rejected:
                with (patch.object(r, "profile_request", return_value={**preview, **bad}) as op,
                      self.assertRaises(RuntimeError)):
                    r.switch_profile(action, TARGET, ids, profile, "gateway-id", line(TARGET))
                op.assert_called_once_with("a", "preview", profile)
            self.command.assert_not_called()
            with patch.object(r, "profile_request", side_effect=[preview, {"version": target}]) as op:
                r.switch_profile(action, TARGET, ids, profile, "gateway-id", line(TARGET))
            self.assertEqual(op.call_args_list, [call("a", "preview", profile), call("a", operation, profile, current)])
            self.assertEqual(self.command.call_args_list, [
                call("docker", "stop", "-t", "15", "gateway-id"), call("docker", "start", "gateway-id")
            ])

    def test_profile_rollback_expects_revision_9(self):
        profile, preview = profile_change()
        profile["version"] = preview["proposedVersion"] = 8
        preview["activeVersion"] = 9
        self.read_env.return_value = line(TARGET)
        self.inspect.side_effect = [False]
        self.public.return_value = 8
        self.command.side_effect = [json.dumps(preview), "", '{"version":8}', ""]
        r.switch_profile("profile-activate", TARGET, self.services.return_value, profile, "gateway-id", line(TARGET))
        self.assertEqual(json.loads(self.command.call_args_list[2].kwargs["stdin"]),
                         {"operation": "activateIfEnabledLinksUnchanged", "profile": profile, "expectedActiveVersion": 9})
        self.public.assert_called_once_with(TARGET)

    def test_class_started_between_profile_checks(self):
        profile, preview = profile_change()
        self.read_env.return_value = line(TARGET)
        self.inspect.side_effect = [False]
        self.idle.side_effect = [None, RuntimeError("busy")]
        with patch.object(r, "profile_request", return_value=preview) as op, self.assertRaisesRegex(RuntimeError, "busy"):
            r.switch_profile("profile-activate", TARGET, self.services.return_value, profile, "gateway-id", line(TARGET))
        op.assert_called_once_with("a", "preview", profile)
        self.assertEqual(self.command.call_args_list, [
            call("docker", "stop", "-t", "15", "gateway-id"), call("docker", "start", "gateway-id")
        ])
        self.public.assert_called_once_with(TARGET)

    def test_profile_change_with_open_gateway_is_rejected(self):
        profile, preview = profile_change()
        self.read_env.return_value = line(TARGET)
        self.inspect.side_effect = [True]
        with patch.object(r, "profile_request", return_value=preview) as op, self.assertRaisesRegex(RuntimeError, "offen"):
            r.switch_profile("profile-activate", TARGET, self.services.return_value, profile, "gateway-id", line(TARGET))
        op.assert_called_once_with("a", "preview", profile)
        self.idle.assert_called_once()
        self.command.assert_called_with("docker", "start", "gateway-id")

    def test_profile_operator_error_reopens_unchanged_gateway(self):
        profile, preview = profile_change()
        self.read_env.return_value = line(TARGET)
        self.inspect.side_effect = [False]
        with patch.object(r, "profile_request", side_effect=[preview, RuntimeError("conflict")]), self.assertRaisesRegex(RuntimeError, "conflict"):
            r.switch_profile("profile-activate", TARGET, self.services.return_value, profile, "gateway-id", line(TARGET))
        self.command.assert_called_with("docker", "start", "gateway-id")
        self.public.assert_called_once_with(TARGET)

    def prepare_open_session(self, states):
        guards = ExitStack()
        self.addCleanup(guards.close)
        self.public.return_value = 14
        self.requested.return_value = (TARGET, r.RESTORE)
        self.services.return_value.update({"app-b": "b", "yjs-relay": "relay"})
        self.replace_services.return_value = self.services.return_value.copy()
        self.video_manifest.return_value = {}
        self.idle.side_effect = self.real_idle
        guards.enter_context(patch.object(r, "verified_profile"))
        guards.enter_context(patch.object(r, "database_status", side_effect=states))
        self.stage = guards.enter_context(patch.object(r, "quiz_stage", return_value=r.RESTORE))
        self.migrate = guards.enter_context(patch.object(r, "migrate_quiz"))

    def test_automatic_app_rename_preserves_quiet_sessions(self):
        state = "open:" + "a" * 64
        self.prepare_open_session([state, state])
        ids = self.services.return_value
        self.read_env.return_value = line(TARGET)
        self.inspect.side_effect = [False]
        self.public.return_value = 15
        profile, preview = profile_change()
        profile["version"] = preview["proposedVersion"] = 15
        preview["activeVersion"] = 14
        with patch.object(r, "profile_request", side_effect=[preview, {"version": 15}]) as op:
            r.switch_profile("profile-sync", TARGET, ids, profile, "gateway-id", line(TARGET))
        self.assertEqual(self.idle.call_args_list, [call(ids, None), call(ids, {"a" * 64})])
        op.assert_called_with("a", "activateIfLinksUnchanged", profile, 14)
        self.command.assert_called_with("docker", "start", "gateway-id")
        self.replace_services.assert_not_called()

    def test_automatic_rename_rejects_changed_session_and_reopens_gateway(self):
        self.prepare_open_session(["open:" + "a" * 64, "open:" + "b" * 64])
        self.inspect.side_effect = [False]
        self.read_env.return_value = line(TARGET)
        profile, preview = profile_change()
        profile["version"] = preview["proposedVersion"] = 15
        preview["activeVersion"] = 14
        with (patch.object(r, "profile_request", return_value=preview) as op,
              self.assertRaisesRegex(RuntimeError, "geänderte Sitzung")):
            r.switch_profile("profile-sync", TARGET, self.services.return_value, profile, "gateway-id", line(TARGET))
        op.assert_called_once_with("a", "preview", profile)
        self.command.assert_called_with("docker", "start", "gateway-id")

    def test_other_profile_changes_and_manual_rename_require_closed_sessions(self):
        self.prepare_open_session(["open:" + "a" * 64] * 4)
        for action, old, new in (("profile-sync", 12, 13), ("profile-sync", 13, 15),
                                 ("profile-activate", 14, 15), ("profile-activate", 15, 14)):
            profile, preview = profile_change()
            profile["version"] = preview["proposedVersion"] = new
            preview["activeVersion"] = old
            if old == 13:
                preview["changes"].append({"field": "editorialMode"})
            with (patch.object(r, "profile_request", return_value=preview) as op,
                  self.assertRaisesRegex(RuntimeError, "geschlossene Sitzungen")):
                r.switch_profile(action, TARGET, self.services.return_value, profile, "gateway-id", line(TARGET))
            op.assert_called_once_with("a", "preview", profile)
        self.command.assert_not_called()

    def test_compatible_update_preserves_open_sessions_and_checks_after_replacement(self):
        state = "open:" + "a" * 64
        self.prepare_open_session([state] * 3)
        r.operate("activate")
        self.assertEqual([c.args[1] for c in self.idle.call_args_list], [None, {"a" * 64}, {"a" * 64}])
        self.migrate.assert_not_called()
        self.replace_services.assert_called_once()
        self.persist.assert_called_once_with(line(BEFORE), line(TARGET))
        self.public.assert_called_with(TARGET)

    def test_new_or_changed_session_behind_gateway_reopens_previous_release(self):
        self.prepare_open_session(["open:" + "a" * 64, "open:" + "b" * 64])
        with self.assertRaisesRegex(RuntimeError, "geänderte Sitzung"):
            r.operate("activate")
        self.replace_services.assert_not_called()
        self.persist.assert_not_called()
        self.command.assert_called_with("docker", "start", "gateway-id")
        self.public.assert_called_with(BEFORE)

    def test_new_session_after_empty_snapshot_is_not_accepted(self):
        self.prepare_open_session(["t", "open:" + "a" * 64])
        with self.assertRaisesRegex(RuntimeError, "geschlossene Sitzungen"):
            r.operate("activate")
        self.replace_services.assert_not_called()
        self.public.assert_called_with(BEFORE)

    def test_schema_drift_while_closing_does_not_run_migration(self):
        self.prepare_open_session(["open:" + "a" * 64] * 2)
        self.stage.side_effect = [r.RESTORE, r.PROTECTION]
        with self.assertRaisesRegex(RuntimeError, "Schemastand"):
            r.operate("activate")
        self.migrate.assert_not_called()
        self.replace_services.assert_not_called()
        self.public.assert_called_with(BEFORE)

    def test_explicit_rollback_and_migration_still_require_no_open_sessions(self):
        self.prepare_open_session(["open:" + "a" * 64] * 2)
        os.environ["CLICK_ROLLBACK_FROM"] = BEFORE.sha
        with self.assertRaisesRegex(RuntimeError, "geschlossene Sitzungen"):
            r.operate("rollback")
        self.inspect.side_effect = [True]
        self.stage.return_value = r.PROTECTION
        self.command.return_value = r.PROTECTION_TREE
        with self.assertRaisesRegex(RuntimeError, "geschlossene Sitzungen"):
            r.operate("activate")
        self.migrate.assert_not_called()
        self.replace_services.assert_not_called()
        self.assertFalse(any(c.args[:2] == ("docker", "stop") for c in self.command.call_args_list))

    def test_failed_upgrade_restores_previous_release_with_same_open_session(self):
        self.prepare_open_session(["open:" + "a" * 64] * 3)
        self.replace_services.side_effect = [RuntimeError("not ready"), self.services.return_value]
        with self.assertRaisesRegex(RuntimeError, "not ready"):
            r.operate("activate")
        self.assertEqual([c.args[0] for c in self.replace_services.call_args_list], [TARGET, BEFORE])
        self.persist.assert_not_called()
        self.public.assert_called_with(BEFORE)

    def test_class_started_between_checks(self):
        self.idle.side_effect = [None, RuntimeError("busy")]
        with self.assertRaises(RuntimeError):
            self.run_approved()
        self.replace_services.assert_not_called()
        self.persist.assert_not_called()
        self.command.assert_called_with("docker", "start", "gateway-id")
        self.public.assert_called_with(BEFORE)

    def test_concurrent_use_after_start_does_not_replace_new_services(self):
        self.idle.side_effect = [None, None, RuntimeError("busy")]
        with self.assertRaisesRegex(RuntimeError, "Manuelle Prüfung"):
            self.run_approved()
        self.replace_services.assert_called_once()
        self.persist.assert_not_called()
        self.command.assert_called_with("docker", "stop", "-t", "15", "gateway-id")

    def test_verify_is_read_only_on_target(self):
        self.deployed.return_value = TARGET
        self.read_env.return_value = line(TARGET)
        r.operate("verify")
        self.public.assert_called_once_with(TARGET)
        self.command.assert_not_called()
        self.persist.assert_not_called()

    def test_activate(self):
        self.run_approved()
        self.persist.assert_called_once_with(line(BEFORE), line(TARGET))
        self.public.assert_called_with(TARGET)

    def test_verify_and_retry_recheck_mounted_files_without_repair(self):
        self.deployed.return_value = TARGET
        self.requested.return_value = (TARGET, True)
        self.read_env.return_value = line(TARGET)
        self.inspect.side_effect = None
        self.inspect.return_value = True
        name = "teaching/clip-v1.mp4"
        data = bytes(range(256)) * 2
        manifest = {name: hashlib.sha256(data).hexdigest()}
        self.video_manifest.return_value = manifest
        with tempfile.TemporaryDirectory() as tmp, patch.object(r, "quiz_stage", return_value=r.RESTORE):
            home = Path(tmp).resolve()
            original = home / "arsnova-videos" / name
            original.parent.mkdir(parents=True)
            original.write_bytes(data)
            with patch.object(r, "PRIVATE", home), patch.object(r, "ORIGINAL", home / "app"):
                directory = self.prepare_copy(manifest)
                original.unlink()
                clip = directory / name
                self.video_mount.return_value = directory
                for action in ("verify", "activate"):
                    r.operate(action)
                self.assertEqual(self.check_videos.call_count, 2)
                self.check_videos.reset_mock()
                # Selbst eine erfolgreiche HTTP-Teilantwort darf beschädigte Dateien nicht verdecken.
                for damage in (data[:16], data[::-1]):
                    clip.write_bytes(damage)
                    for action in ("verify", "activate"):
                        with self.subTest(action=action, size=len(damage)), self.assertRaises(RuntimeError):
                            r.operate(action)
                        self.assertEqual(clip.read_bytes(), damage)
                clip.write_bytes(data)
                other = directory.rename(home / ("videos-" + "0" * 64))
                self.video_mount.return_value = other
                with self.assertRaises(RuntimeError):
                    r.operate("verify")
                self.assertFalse(directory.exists())
                self.video_mount.return_value = None
                with self.assertRaises(RuntimeError):
                    r.operate("activate")
                self.assertFalse(directory.exists())
                self.check_videos.assert_not_called()
        self.prepare_videos.assert_not_called()
        self.replace_services.assert_not_called()
        self.persist.assert_not_called()
        self.command.assert_not_called()

    def test_video_archive_error_precedes_outage(self):
        self.requested.return_value = (TARGET, True)
        self.prepare_videos.side_effect = RuntimeError("archive")
        with patch.object(r, "quiz_stage", return_value=r.RESTORE), self.assertRaisesRegex(RuntimeError, "archive"):
            self.run_approved()
        self.replace_services.assert_not_called()
        self.command.assert_called_once_with("docker", "pull", "--platform", "linux/amd64", TARGET.image, timeout=600)

    def test_failed_video_probe_restores_previous_mount_before_reopening(self):
        self.requested.return_value = (TARGET, True)
        self.video_mount.side_effect = [Path("/previous"), self.prepare_videos.return_value]
        self.check_videos.side_effect = RuntimeError("video")
        with (patch.object(r, "quiz_stage", return_value=r.RESTORE), patch.object(r, "migrate_quiz"),
              self.assertRaisesRegex(RuntimeError, "video")):
            self.run_approved()
        self.assertEqual(self.replace_services.call_args_list, [
            call(TARGET, self.services.return_value, self.prepare_videos.return_value),
            call(BEFORE, self.services.return_value, Path("/previous")),
        ])
        self.persist.assert_not_called()
        self.public.assert_called_with(BEFORE)

    def test_migration_failure_reopens_unchanged_source(self):
        self.requested.return_value = (TARGET, r.RESTORE)
        with patch.object(r, "quiz_stage", return_value=False), patch.object(
            r, "migrate_quiz", side_effect=RuntimeError("migration")
        ) as migrate, self.assertRaisesRegex(RuntimeError, "migration"):
            self.run_approved()
        migrate.assert_called_once_with("db", TARGET.image, r.RESTORE)
        self.command.assert_called_with("docker", "start", "gateway-id")
        self.replace_services.assert_not_called()
        self.persist.assert_not_called()

    def test_link_migration_on_profile_9_only_from_approved_protection_tree(self):
        self.public.return_value = 9
        self.requested.return_value = (TARGET, r.RESTORE)
        with patch.object(r, "verified_profile"), patch.object(r, "quiz_stage", return_value=r.PROTECTION), patch.object(r, "transition") as transition:
            self.command.return_value = "other"
            with self.assertRaisesRegex(RuntimeError, "Ausgangsstand"):
                self.run_approved()
            transition.assert_not_called()
            self.inspect.side_effect = [True]
            self.command.return_value = r.PROTECTION_TREE
            self.run_approved()
            self.assertEqual(transition.call_args.args[5], r.RESTORE)

    def test_no_incompatible_release_on_profile_9(self):
        self.public.return_value = 9
        self.requested.return_value = (TARGET, r.RESTORE)
        self.command.return_value = "{}"
        with self.assertRaisesRegex(RuntimeError, "Profilvorlage"):
            self.run_approved()
        self.idle.assert_not_called()
        self.replace_services.assert_not_called()

    def test_no_old_app_on_profile_8(self):
        self.public.return_value = 8
        self.read_env.return_value = line(TARGET)
        with self.assertRaisesRegex(RuntimeError, "Altstand"):
            self.run_approved("rollback")
        self.command.assert_not_called()

    def test_approved_offline_rollback(self):
        self.read_env.return_value = line(TARGET)
        self.run_approved("rollback")
        self.assertNotIn("pull", [c.args[1] for c in self.command.call_args_list])
        self.persist.assert_called_once_with(line(TARGET), line(BEFORE))
        self.public.assert_called_with(BEFORE)

    def test_failed_upgrade_restores_previous_version(self):
        self.replace_services.side_effect = [RuntimeError("not ready"), None]
        with self.assertRaisesRegex(RuntimeError, "not ready"):
            self.run_approved()
        self.assertEqual(
            [c.args[0] for c in self.replace_services.call_args_list],
            [TARGET, BEFORE],
        )
        self.persist.assert_not_called()
        self.public.assert_called_with(BEFORE)

    def test_unknown_state_keeps_gateway_closed(self):
        self.replace_services.side_effect = RuntimeError("not ready")
        with self.assertRaises(RuntimeError):
            self.run_approved()
        self.command.assert_called_with("docker", "stop", "-t", "15", "gateway-id")

    def test_no_automatic_switch_after_reopening(self):
        self.public.side_effect = [2, RuntimeError("https")]
        with self.assertRaisesRegex(RuntimeError, "https"):
            self.run_approved()
        self.replace_services.assert_called_once()
        self.persist.assert_called_once_with(line(BEFORE), line(TARGET))


if __name__ == "__main__":
    unittest.main()
