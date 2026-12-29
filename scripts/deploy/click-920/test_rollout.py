"""Lokale Vertragstests ohne Netzwerk, Docker oder Verlagszugang."""

import io
import json
import os
import subprocess
import tempfile
import unittest
from contextlib import ExitStack, redirect_stdout
from pathlib import Path
from unittest.mock import patch

import rollout as r


def line(sha):
    return f"STAGING_IMAGE={r.IMAGES[sha]}\n".encode()


class PlanTest(unittest.TestCase):
    def test_digest_and_env_round_trip(self):
        for ref in r.IMAGES.values():
            self.assertRegex(ref, r"^ghcr\.io/kqc-real/arsnova\.eu@sha256:[0-9a-f]{64}$")
        self.assertNotEqual(*r.IMAGES.values())
        original = b"RUNS=true\n" + line(r.BEFORE) + b"OTHER=untouched\n"
        changed = r.change_env(original, r.BEFORE, r.TARGET)
        self.assertEqual(changed, original.replace(line(r.BEFORE), line(r.TARGET)))
        self.assertEqual(r.change_env(changed, r.TARGET, r.BEFORE), original)
        for bad in [
            b"",
            line(r.TARGET),
            original * 2,
            original + b"export STAGING_IMAGE=x\n",
        ]:
            with self.assertRaises(RuntimeError):
                r.change_env(bad, r.BEFORE, r.TARGET)

    def test_atomic_save_and_concurrent_edit(self):
        with (
            tempfile.TemporaryDirectory() as tmp,
            patch.object(r, "PRIVATE", Path(tmp)),
        ):
            env = Path(tmp) / "env"
            env.write_bytes(line(r.BEFORE))
            env.chmod(0o600)
            r.persist(line(r.BEFORE), line(r.TARGET))
            self.assertEqual(env.stat().st_mode & 0o777, 0o600)
            with self.assertRaises(RuntimeError):
                r.persist(line(r.BEFORE), b"wrong")
            self.assertEqual(env.read_bytes(), line(r.TARGET))
            self.assertEqual(list(Path(tmp).iterdir()), [env])

    def test_only_local_amd64_reference_with_correct_version(self):
        for arch, name, version, valid in [
            ("linux/amd64", r.TARGET, r.TARGET, True),
            ("linux/arm64", r.TARGET, r.TARGET, False),
            ("linux/amd64", r.BEFORE, r.TARGET, False),
            ("linux/amd64", r.TARGET, r.BEFORE, False),
        ]:
            with patch.object(
                r,
                "command",
                side_effect=[
                    f"{arch} id " + json.dumps([r.IMAGES[name]]),
                    json.dumps(["APP_VERSION=" + version]),
                ],
            ):
                if valid:
                    self.assertEqual(r.local_image(r.TARGET), "id")
                else:
                    with self.assertRaises(RuntimeError):
                        r.local_image(r.TARGET)

    def test_config_disallows_external_volume_and_migration_entrypoint(self):
        image = r.IMAGES[r.BEFORE]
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

    def test_public_checks_both_replicas_and_https(self):
        def data(payload):
            return json.dumps({"result": {"data": payload}}) + "\n200"

        health = data({"version": r.TARGET, "status": "ok", "redis": "ok"})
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
        trio = [health, profile, html]
        with (
            patch.object(r, "command", side_effect=trio * 3),
            patch.object(r, "transport_probe") as transport,
        ):
            r.public(r.TARGET)
            self.assertEqual([c.args[0] for c in transport.call_args_list], [3001, 13101, 443, 13202])
        for bad in (
            [health, profile, html.replace("a" * 64, "b" * 64)],
            [health.replace(r.TARGET, r.BEFORE), profile, html],
            [health, profile, html.replace("arsnova.click", "arsnova.eu")],
            [health, profile, html.replace("200", "302")],
            [health, profile, html.replace("a" * 64, r.OLD_BUILD)],
        ):
            with (
                patch.object(r, "command", side_effect=trio * 2 + bad),
                patch.object(r, "transport_probe"),
            ):
                with self.assertRaises(RuntimeError):
                    r.public(r.TARGET)

    def test_stale_frontend_with_new_backend_fails(self):
        health = {"version": r.TARGET, "status": "ok", "redis": "ok"}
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
                r.public(r.TARGET)

    def test_only_four_services_without_pull_or_dependencies(self):
        ids = {s: s for s in r.KEEP}
        with (
            patch.object(r, "compose") as compose,
            patch.object(r, "idle"),
            patch.object(r, "services", return_value=ids),
        ):
            r.replace_services(r.TARGET, ids)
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
                image=r.IMAGES[r.TARGET],
                timeout=180,
            )


class SwitchTest(unittest.TestCase):
    def setUp(self):
        ctx = ExitStack()
        self.addCleanup(ctx.close)
        ctx.enter_context(redirect_stdout(io.StringIO()))
        ctx.enter_context(patch.dict(os.environ, {"CLICK_920_APPROVED": ""}))
        for name in (
            "local_image",
            "services",
            "idle",
            "command",
            "public",
            "persist",
            "replace_services",
            "read_env",
            "check_config",
            "fixed_files",
            "inspect",
        ):
            setattr(self, name, ctx.enter_context(patch.object(r, name)))
        self.fixed_files.return_value = "gateway-id"
        self.services.return_value = {"app-a": "a"}
        self.read_env.return_value = line(r.BEFORE)
        self.inspect.side_effect = [True, False]
        ctx.enter_context(patch.object(r.time, "sleep"))

    def run_approved(self, action="activate"):
        source, target = (r.BEFORE, r.TARGET) if action == "activate" else (r.TARGET, r.BEFORE)
        os.environ["CLICK_920_APPROVED"] = f"{action}:{source}:{target}"
        r.operate(action)

    def test_inspection_is_read_only(self):
        r.operate("inspect")
        self.command.assert_not_called()
        self.persist.assert_not_called()
        self.replace_services.assert_not_called()

    def test_no_implicit_or_reverse_permission(self):
        for value in ("", "yes", f"rollback:{r.TARGET}:{r.BEFORE}"):
            os.environ["CLICK_920_APPROVED"] = value
            with self.assertRaises(RuntimeError):
                r.operate("activate")
        self.command.assert_not_called()
        self.fixed_files.assert_not_called()

    def test_gateway_change_stops_before_outage(self):
        self.fixed_files.side_effect = ["gateway-id", "other"]
        with self.assertRaises(RuntimeError):
            self.run_approved()
        self.command.assert_not_called()
        self.replace_services.assert_not_called()

    def test_missing_local_image_before_outage(self):
        self.local_image.side_effect = RuntimeError("digest")
        with self.assertRaises(RuntimeError):
            self.run_approved()
        self.command.assert_not_called()

    def test_rejection_before_outage(self):
        self.idle.side_effect = RuntimeError("busy")
        with self.assertRaises(RuntimeError):
            self.run_approved()
        self.command.assert_not_called()
        self.replace_services.assert_not_called()

    def test_class_started_between_checks(self):
        self.idle.side_effect = [None, RuntimeError("busy")]
        with self.assertRaises(RuntimeError):
            self.run_approved()
        self.replace_services.assert_not_called()
        self.persist.assert_not_called()
        self.command.assert_called_with("docker", "start", "gateway-id")
        self.public.assert_called_with(r.BEFORE)

    def test_concurrent_use_after_start_does_not_replace_new_services(self):
        self.idle.side_effect = [None, None, RuntimeError("busy")]
        with self.assertRaisesRegex(RuntimeError, "Manuelle Prüfung"):
            self.run_approved()
        self.replace_services.assert_called_once()
        self.persist.assert_not_called()
        self.command.assert_called_once_with("docker", "stop", "-t", "15", "gateway-id")

    def test_verify_is_read_only_on_target(self):
        self.read_env.return_value = line(r.TARGET)
        r.operate("verify")
        self.public.assert_called_once_with(r.TARGET)
        self.command.assert_not_called()
        self.persist.assert_not_called()

    def test_activate(self):
        self.run_approved()
        self.persist.assert_called_once_with(line(r.BEFORE), line(r.TARGET))
        self.public.assert_called_with(r.TARGET)

    def test_approved_offline_rollback(self):
        self.read_env.return_value = line(r.TARGET)
        self.run_approved("rollback")
        self.persist.assert_called_once_with(line(r.TARGET), line(r.BEFORE))
        self.public.assert_called_with(r.BEFORE)

    def test_failed_upgrade_restores_previous_version(self):
        self.replace_services.side_effect = [RuntimeError("not ready"), None]
        with self.assertRaisesRegex(RuntimeError, "not ready"):
            self.run_approved()
        self.assertEqual(
            [c.args[0] for c in self.replace_services.call_args_list],
            [r.TARGET, r.BEFORE],
        )
        self.persist.assert_not_called()
        self.public.assert_called_with(r.BEFORE)

    def test_unknown_state_keeps_gateway_closed(self):
        self.replace_services.side_effect = RuntimeError("not ready")
        with self.assertRaises(RuntimeError):
            self.run_approved()
        self.command.assert_called_once_with("docker", "stop", "-t", "15", "gateway-id")

    def test_no_automatic_switch_after_reopening(self):
        self.public.side_effect = [None, RuntimeError("https")]
        with self.assertRaisesRegex(RuntimeError, "https"):
            self.run_approved()
        self.replace_services.assert_called_once()
        self.persist.assert_called_once_with(line(r.BEFORE), line(r.TARGET))


if __name__ == "__main__":
    unittest.main()
