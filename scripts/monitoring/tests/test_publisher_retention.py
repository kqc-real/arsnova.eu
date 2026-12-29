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
