#!/usr/bin/env python3
"""Wegwerfprobe für die aggregierte Fristmessung, ohne Zugang zum Betrieb."""

import datetime
import http.server
import json
import os
from pathlib import Path
import secrets
import ssl
import subprocess
import sys
import tempfile
import threading
import time

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "monitoring"))
import arsnova_monitor as monitor

FIELDS = {"late", "held", "invalid", "pending", "projections"}


def evaluate_retention(sample):
    if (not isinstance(sample, dict) or set(sample) != FIELDS
            or any(type(n) is not int or n < 0 for n in sample.values())):
        return monitor.probe_failure_result()
    alerts = []
    for key in ("late", "invalid", "projections", "pending"):
        if sample[key]:
            alerts.append({
                "id": "retention_" + key,
                "level": "warning" if key == "pending" else "critical",
                "observed": sample[key],
                "threshold": 0,
                "label": "Fristen " + key,
            })
    return {
        "level": alerts[0]["level"] if alerts else "ok",
        "alerts": alerts,
        "telemetryAvailable": True,
    }


def receive_and_check(directory, overdue, recovered):
    # Der synthetische Empfänger kennt weder Hostnamen noch Betriebsschlüssel.
    cert = str(directory / "server.pem")
    key = str(directory / "server.key")
    subprocess.run([
        "openssl", "req", "-newkey", "rsa:2048", "-nodes", "-x509", "-days", "1",
        "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1",
        "-keyout", key, "-out", cert,
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    os.environ["SSL_CERT_FILE"] = cert
    os.environ["no_proxy"] = "127.0.0.1"
    secret = secrets.token_hex(32)
    received = []

    class Receiver(http.server.BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def do_POST(self):
            if self.path != "/test" or self.headers.get("Authorization") != "Bearer " + secret:
                self.send_error(403)
                return
            data = self.rfile.read(int(self.headers["Content-Length"]))
            assert secret.encode() not in data
            received.append(json.loads(data))
            # Ein fehlgeschlagener Erstversuch darf den Alarm nicht quittieren.
            self.send_response(503 if len(received) == 1 else 204)
            self.end_headers()

    with http.server.HTTPServer(("127.0.0.1", 0), Receiver) as server:
        tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        tls.load_cert_chain(cert, key)
        server.socket = tls.wrap_socket(server.socket, server_side=True)
        url = f"https://127.0.0.1:{server.server_port}/test"
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        state_file = directory / "state.json"
        now = int(time.time())

        def observe(sample, elapsed):
            result = evaluate_retention(sample)
            event, next_state, notice = monitor.notification_decision(
                monitor.load_state(state_file), result, now + elapsed,
            )
            if event:
                payload = monitor.build_notification(
                    notice["notificationResult"], event, "isolated-retention",
                    datetime.datetime.now(datetime.timezone.utc).isoformat(),
                    test_alert=True, resolved_alerts=notice["resolvedAlerts"],
                )
                monitor.post_json(url, payload, secret)
            monitor.save_state(state_file, next_state)
            return event

        try:
            assert evaluate_retention(recovered)["level"] == "ok" and recovered["held"] >= 2
            assert evaluate_retention(overdue)["level"] == "critical" and overdue["late"] >= 2
            for missing in (None, {}, {"late": 0}, dict(recovered, held=False)):
                assert not evaluate_retention(missing)["telemetryAvailable"]
            try:
                observe(overdue, 0)
                raise AssertionError("Empfängerfehler wurde übergangen")
            except monitor.MonitorError:
                assert not state_file.exists() and len(received) == 1
            assert observe(overdue, 60) == "alert"
            assert observe(overdue, 120) == "update"
            assert observe(None, 180) == "update"
            assert observe(recovered, 240) is None
            assert observe(recovered, 300) == "recovery"
            assert observe(recovered, 360) is None
            assert [r["event"] for r in received] == ["alert", "alert", "update", "update", "recovery"]
            assert all(r["schema"] == "arsnova-monitoring-alert/v1" and r["test"] for r in received)
            assert received[1]["level"] == "critical" and received[-1]["level"] == "ok"
            ids = {x["id"] for x in received[3]["alerts"]}
            assert {"monitor_probe_failed", "retention_pending", "retention_late"} <= ids
            assert {x["id"] for x in received[-1]["resolvedAlerts"]} == ids
            print("OK HTTPS-Laborempfänger: 503, Zustellwiederholung, Rückstand, Messausfall und Entwarnung")
        finally:
            server.shutdown()
            thread.join()


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Prüfungen nicht deaktivieren")
    measurements = json.load(sys.stdin)
    with tempfile.TemporaryDirectory(dir="tmp") as work:
        receive_and_check(Path(work).resolve(), measurements["overdue"], measurements["recovered"])
