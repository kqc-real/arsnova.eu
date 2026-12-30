"""Independent publisher-retention probe. No database or external webhooks."""

import contextlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import arsnova_monitor as monitor  # noqa: E402


def sample(at, **values):
    return json.dumps({
        "measuredAt": at, "invalid": 0, "held": 0, "pending": 0,
        "projections": 0, "late": 0, **values,
    })


class PublisherRetentionTest(unittest.TestCase):
    def test_ilert_only_for_retention_scoped_hosts_and_protected_files(self):
        with tempfile.TemporaryDirectory() as work:
            config = Path(work) / "ilert.json"
            creds = {"events": "synthetic-integration-key", "ping": "https://beat.ilert.com/api/pings/synthetic-id"}
            config.write_text(json.dumps(creds))
            config.chmod(0o644)
            with self.assertRaises(monitor.MonitorError):
                monitor.ilert_config(config)
            config.chmod(0o600)
            self.assertEqual(monitor.ilert_config(config), (creds["events"], creds["ping"]))
            with mock.patch.dict(monitor.os.environ, {"MONITORING_ILERT_CONFIG": str(config)}, clear=True):
                with self.assertRaises(monitor.MonitorError):
                    monitor.run([])
                monitor.os.environ["MONITORING_WEBHOOK_URL"] = "https://example.invalid"
                with self.assertRaises(monitor.MonitorError):
                    monitor.run(["--publisher-retention"])
            for bad in ["https://beat.ilert.com.example.org/api/pings/synthetic-id", "http://beat.ilert.com/api/pings/synthetic-id"]:
                config.write_text(json.dumps({**creds, "ping": bad}))
                with self.assertRaises(monitor.MonitorError):
                    monitor.ilert_config(config)

    def test_ilert_retries_grouping_heartbeat_and_recovery(self):
        with tempfile.TemporaryDirectory() as work:
            config = Path(work) / "ilert.json"
            creds = {"events": "synthetic-integration-key", "ping": "https://beat.ilert.com/api/pings/synthetic-id"}
            config.write_text(json.dumps(creds))
            config.chmod(0o600)
            env = {"MONITORING_ILERT_CONFIG": str(config), "MONITORING_INSTANCE": "probe"}
            output = io.StringIO()
            with (mock.patch.dict(monitor.os.environ, env, clear=True),
                  mock.patch.object(monitor, "post_json") as send,
                  mock.patch.object(monitor, "ping_heartbeat") as ping,
                  contextlib.redirect_stdout(output)):
                def run(at, dry=False, **values):
                    with (mock.patch.object(monitor.time, "time", return_value=at),
                          mock.patch.object(sys, "stdin", io.StringIO(sample(at, **values)))):
                        return monitor.run(["--publisher-retention"] + (["--dry-run"] if dry else []))
                run(100, dry=True, late=1)
                send.assert_not_called()
                ping.assert_not_called()
                send.side_effect = monitor.MonitorError("unavailable")
                with self.assertRaises(monitor.MonitorError):
                    run(160, late=1)
                ping.assert_not_called()
                send.side_effect = None
                run(220, late=1)
                run(280, late=1, invalid=1)
                run(340)
                self.assertEqual(send.call_count, 3)
                run(400)
                self.assertEqual(ping.call_count, 4)
                ping.assert_called_with(creds["ping"])
                events = [c.args[1] for c in send.call_args_list]
                self.assertTrue(all(c.args[0] == "https://api.ilert.com/api/events" for c in send.call_args_list))
                self.assertEqual({e["alertKey"] for e in events}, {"retention-probe"})
                self.assertEqual([e["eventType"] for e in events], ["ALERT", "ALERT", "ALERT", "RESOLVE"])
                self.assertEqual(events[2]["customDetails"]["event"], "update")
                state = (config.parent / "publisher-retention-probe.json").read_text()
                for secret in creds.values():
                    self.assertNotIn(secret, state + output.getvalue())

    def test_exact_fresh_aggregate_required(self):
        for raw in [
            "", "null", "[]", "{}", "truncated", sample(0), sample(849), sample(1001),
            sample(920), sample(950, pending=-1), sample(950, invalid=True),
            sample(950, held=1.5), sample(950, extra="private"),
            sample(950)[:-1] + ', "late": 1}', sample(950) * 2, sample(950) + " " * 4096,
        ]:
            with self.subTest(raw=raw[:90]):
                result, measured = monitor.retention_result(raw, 1000, 920)
                self.assertEqual(measured, 920)
                self.assertEqual(result["level"], "critical")
                self.assertFalse(result["telemetryAvailable"])
                self.assertNotIn("private", json.dumps(result))
        result, measured = monitor.retention_result(sample(850, held=2), 1000, 0)
        self.assertEqual((result["level"], measured), ("ok", 850))

    def test_alerts_and_holds(self):
        state = monitor.empty_state()
        for at, expected in [(100, None), (160, "alert")]:
            result, _ = monitor.retention_result(
                sample(at, pending=1, held=3, projections=2), at, 0
            )
            event, state, _ = monitor.notification_decision(state, result, at)
            self.assertEqual(event, expected)
        self.assertEqual(state["activeLevel"], "warning")
        self.assertEqual({a["id"] for a in state["activeAlerts"]},
                         {"retention_pending", "retention_projections"})
        for key in ["late", "invalid"]:
            result, _ = monitor.retention_result(sample(200, **{key: 1}), 200, 0)
            event, state, _ = monitor.notification_decision(monitor.empty_state(), result, 200)
            self.assertEqual((event, state["activeLevel"]), ("alert", "critical"))

    def test_delivery_retry_measurement_failure_and_recovery(self):
        env = {
            "MONITORING_INSTANCE": "lab",
            "MONITORING_WEBHOOK_URL": "https://example.invalid/alarms",
        }
        with (
            tempfile.TemporaryDirectory() as work,
            mock.patch.object(monitor, "DEFAULT_STATE_FILE", Path(work) / "state.json"),
            mock.patch.dict(monitor.os.environ, env, clear=True),
            mock.patch.object(monitor, "post_json") as send,
            mock.patch.object(monitor, "fetch_live_result", side_effect=AssertionError),
            contextlib.redirect_stdout(io.StringIO()),
        ):
            target = Path(work) / "publisher-retention-lab.json"

            def run(now, raw):
                with (
                    mock.patch.object(sys, "stdin", io.StringIO(raw)),
                    mock.patch.object(monitor.time, "time", return_value=now),
                ):
                    return monitor.run(["--publisher-retention"])

            send.side_effect = monitor.MonitorError("unavailable")
            with self.assertRaises(monitor.MonitorError):
                run(100, sample(100, late=1))
            self.assertFalse(target.exists())
            send.side_effect = None
            self.assertEqual(run(160, sample(160, late=1)), 0)
            self.assertEqual(send.call_args.args[1]["event"], "alert")
            run(220, sample(160))
            self.assertEqual({a["id"] for a in send.call_args.args[1]["alerts"]},
                             {"retention_late", "monitor_probe_failed"})
            run(280, sample(280))
            self.assertEqual(send.call_count, 3)
            run(340, sample(340, held=2))
            self.assertEqual(send.call_args.args[1]["event"], "recovery")
            self.assertEqual(json.loads(target.read_text())["measuredAt"], 340)
            self.assertFalse(monitor.DEFAULT_STATE_FILE.exists())

    def test_dry_run_does_not_send_or_store_input(self):
        with (
            mock.patch.dict(monitor.os.environ, {"MONITORING_INSTANCE": "demo"}, clear=True),
            mock.patch.object(monitor, "post_json", side_effect=AssertionError),
            mock.patch.object(monitor, "save_state", side_effect=AssertionError),
            mock.patch.object(sys, "stdin", io.StringIO("private")),
            contextlib.redirect_stdout(io.StringIO()) as output,
        ):
            self.assertEqual(monitor.run(["--publisher-retention", "--dry-run"]), 1)
            self.assertNotIn("private", output.getvalue())
