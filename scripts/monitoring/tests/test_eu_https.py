"""Exercise the combined EU job without network access or real credentials."""
import contextlib
import io
import json
import ssl
import sys
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import arsnova_monitor as monitor  # noqa: E402


class PublicTargetsTest(unittest.TestCase):
    def test_https_only_known_targets_no_redirects_no_auth(self):
        with mock.patch.object(monitor.urllib.request, "build_opener") as build:
            op = build.return_value
            response = op.open.return_value.__enter__.return_value
            response.status = 200
            response.headers.get_content_type.return_value = "text/html"
            response.read.return_value = b'<base href="/de/"><app-root></app-root>'
            self.assertEqual(monitor.probe_eu_https("/de/"), "ok")
            req = op.open.call_args.args[0]
            self.assertEqual(req.full_url, "https://arsnova.eu/de/")
            self.assertEqual(req.get_method(), "GET")
            self.assertFalse(req.has_header("Authorization"))
            self.assertIn(monitor.NoRedirectHandler, [type(h) for h in build.call_args.args])
            self.assertEqual(op.open.call_args.kwargs["timeout"], 5)
            response.read.return_value = b"x" * (1024 * 1024 + 1)
            self.assertEqual(monitor.probe_eu_https("/de/"), "too_large")
            response.status = 302
            self.assertEqual(monitor.probe_eu_https("/de/"), "http_302")
            for error, code in [
                (urllib.error.HTTPError(req.full_url, 503, "failed", {}, None), "http_503"),
                (urllib.error.URLError(ssl.SSLCertVerificationError()), "tls"),
                (TimeoutError(), "timeout"),
                (urllib.error.URLError(OSError()), "network"),
            ]:
                op.open.side_effect = error
                self.assertEqual(monitor.probe_eu_https("/"), code)
            with self.assertRaises(monitor.MonitorError):
                monitor.probe_eu_https("//example.invalid/")

    def test_invalid_content_and_unavailable_redis_fail_even_with_200(self):
        check = monitor.check_eu_content
        self.assertEqual(check("/", "text/html", b"arsnova.eu /de/"), "ok")
        self.assertEqual(check("/", "text/html", b"maintenance"), "invalid_home")
        self.assertEqual(check("/de/", "text/html", b"arsnova.eu"), "invalid_app")
        for mime, data, expected in [
            ("text/html", b"ok", "content_type"),
            ("application/json", b"{}", "invalid_health"),
            ("application/json", b"{", "invalid_health"),
            ("application/json", b'{"result":{"data":{"status":"offline"}}}', "status"),
            ("application/json", b'{"result":{"data":{"status":"ok","redis":"unavailable"}}}', "redis"),
            ("application/json", b'{"result":{"data":{"status":"ok","redis":"ok"}}}', "ok"),
        ]:
            self.assertEqual(check("/trpc/health.check", mime, data), expected)


class CombinedJobTest(unittest.TestCase):
    def setUp(self):
        stack = contextlib.ExitStack()
        self.addCleanup(stack.close)
        self.root = Path(stack.enter_context(tempfile.TemporaryDirectory()))
        self.config = self.root / "ilert.json"
        self.key = "synthetic-https-events"
        self.ping = "https://beat.ilert.com/api/pings/fixture-id-1234"
        self.config.write_text(json.dumps({"events": self.key, "ping": self.ping}))
        self.config.chmod(0o600)
        self.production = "arsnova-eu-retention"
        stack.enter_context(mock.patch.dict(monitor.os.environ, {
            "MONITORING_INSTANCE": self.production,
            "MONITORING_ILERT_CONFIG": str(self.config),
        }, clear=True))
        self.output = stack.enter_context(contextlib.redirect_stdout(io.StringIO()))
        self.record = mock.Mock()
        for name in ("eu_https_checks", "post_json", "ping_heartbeat"):
            mocked = stack.enter_context(mock.patch.object(monitor, name))
            self.record.attach_mock(mocked, name)

    def cycle(self, at, failure=None, late=0, dry=False):
        checks = dict.fromkeys(monitor.EU_PATHS, "ok")
        if failure:
            checks[failure] = "http_503"
        self.record.eu_https_checks.return_value = checks
        raw = json.dumps(dict(measuredAt=at, invalid=0, held=0, pending=0, projections=0, late=late))
        args = ["--publisher-retention", "--arsnova-eu-https"]
        with mock.patch.object(sys, "stdin", io.StringIO(raw)), mock.patch.object(monitor.time, "time", return_value=at):
            return monitor.run(args + (["--dry-run"] if dry else []))

    def test_alarms_are_separate_and_heartbeat_is_last(self):
        self.cycle(100, "/")
        self.assertFalse(self.record.post_json.called)
        self.cycle(160, "/de/", late=1)
        self.assertEqual([x[0] for x in self.record.mock_calls][-4:],
                         ["post_json", "eu_https_checks", "post_json", "ping_heartbeat"])
        self.cycle(220, late=1)
        self.assertEqual(self.record.post_json.call_count, 2)
        self.cycle(280, late=1)
        self.cycle(340)
        self.cycle(400)
        events = [c.args[1] for c in self.record.post_json.call_args_list]
        self.assertEqual([(e["alertKey"], e["eventType"]) for e in events], [
            ("retention-arsnova-eu-retention", "ALERT"), ("arsnova-eu-https", "ALERT"),
            ("arsnova-eu-https", "RESOLVE"), ("retention-arsnova-eu-retention", "RESOLVE"),
        ])
        self.assertEqual(self.record.ping_heartbeat.call_count, 6)
        for key in (self.key, self.ping):
            self.assertNotIn(key, self.output.getvalue())
            for f in self.root.glob("*-*.json"):
                self.assertNotIn(key, f.read_text())

    def test_flapping_gap_dry_run_and_scope(self):
        self.assertEqual(self.cycle(100, "/", dry=True), 1)
        self.assertEqual(list(self.root.iterdir()), [self.config])
        self.assertFalse(self.record.ping_heartbeat.called)
        self.cycle(160, "/")
        self.cycle(220)
        self.cycle(280, "/")
        self.cycle(500, "/")
        self.assertFalse(self.record.post_json.called)
        monitor.os.environ["MONITORING_INSTANCE"] = "another-host"
        with self.assertRaises(monitor.MonitorError):
            self.cycle(560)
        with self.assertRaises(monitor.MonitorError):
            monitor.run(["--arsnova-eu-https"])

    def test_failed_delivery_does_not_acknowledge_or_block_other_alert(self):
        self.cycle(100, "/")
        self.record.post_json.side_effect = [monitor.MonitorError("unavailable"), None]
        with self.assertRaises(monitor.MonitorError):
            self.cycle(160, "/", late=1)
        self.assertEqual(self.record.post_json.call_count, 2)
        self.assertEqual(self.record.ping_heartbeat.call_count, 1)
        self.record.post_json.side_effect = None
        self.cycle(220, late=1)
        self.assertEqual(self.record.post_json.call_args.args[1]["alertKey"], "retention-" + self.production)
        self.record.post_json.side_effect = monitor.MonitorError("unavailable")
        with self.assertRaises(monitor.MonitorError):
            self.cycle(280, late=1)
        self.assertEqual(self.record.ping_heartbeat.call_count, 2)
        self.record.post_json.side_effect = None
        self.cycle(340, late=1)
        self.assertEqual(self.record.post_json.call_args.args[1]["eventType"], "RESOLVE")
        self.assertEqual(self.record.ping_heartbeat.call_count, 3)

    def test_test_instance_has_own_key_and_state(self):
        monitor.os.environ["MONITORING_INSTANCE"] = "arsnova-eu-https-test"
        self.cycle(100, "/")
        self.cycle(160, "/")
        payload = self.record.post_json.call_args.args[1]
        self.assertEqual(payload["alertKey"], "arsnova-eu-https-test")
        self.assertTrue(payload["summary"].startswith("[TEST]"))
        self.assertFalse((self.root / ("https-" + self.production + ".json")).exists())
