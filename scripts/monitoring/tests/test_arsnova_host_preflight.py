import contextlib
import io
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import arsnova_host_preflight as preflight


CHECKOUT = Path("/home/deploy/arsnova.eu").resolve()


def unit(name, *, enabled="enabled", active="active", **fields):
    return {
        "Id": name, "UnitFileState": enabled, "ActiveState": active, "LoadState": "loaded",
        **fields,
    }


def official_timers():
    return [
        unit(name, Triggers=service, Persistent="yes", TimersCalendar="{ OnCalendar=*-*-* 02:30:00 }")
        for name, service in preflight.OFFSITE_TIMERS.items()
    ]


class HostPreflightTests(unittest.TestCase):
    def test_detects_legacy_start_and_stop_without_exposing_arguments(self):
        old = unit(
            "arsnova.service", active="inactive",
            ExecStart="{ argv[]=/usr/bin/docker compose up -d --env-file secret.env ; }",
            ExecStop="{ argv[]=/usr/bin/docker compose down ; }",
        )
        findings = preflight.inspect_units([old, *official_timers()], CHECKOUT, "app")
        self.assertEqual(len(findings), 1)
        self.assertIn("arsnova.service", findings[0])
        self.assertIn("(ExecStart, ExecStop)", findings[0])
        self.assertNotIn("secret.env", findings[0])

    def test_detects_disabled_but_running_unit_from_checkout(self):
        unit_with_stop = unit(
            "local-start.service", enabled="disabled", WorkingDirectory=str(CHECKOUT / "deploy"),
            ExecStopPost="/usr/bin/docker-compose down -v",
        )
        findings = preflight.inspect_units([unit_with_stop], CHECKOUT, "llm")
        self.assertIn("(ExecStopPost)", findings[0])

    def test_allows_disabled_legacy_and_unrelated_services(self):
        units = [
            unit("arsnova.service", enabled="disabled", active="inactive", ExecStart="docker compose up -d"),
            unit("other-compose.service", WorkingDirectory="/srv/other", ExecStart="docker compose up -d"),
            unit("observe.service", WorkingDirectory=str(CHECKOUT), ExecStart="./scripts/prod-compose.sh ps"),
            unit(preflight.LEGACY_TIMER, enabled="disabled", active="inactive", Triggers=preflight.LEGACY_BACKUP),
            unit(preflight.LEGACY_BACKUP, enabled="static", active="failed"),
            *official_timers(),
        ]
        self.assertEqual(preflight.inspect_units(units, CHECKOUT, "app"), [])

    def test_detects_wrapper_or_explicit_production_compose_file(self):
        paths = (
            "./scripts/prod-compose.sh up -d",
            "./scripts/prod-text-sidecars.sh --rollback",
            "./scripts/prod-replicas.sh enable-third",
            "docker compose -f /other/install/docker-compose.llm.yml up -d",
            "npm run llm:prod -- up -d",
            f"/bin/sh -c 'cd {CHECKOUT} && docker compose up -d'",
        )
        for path in paths:
            with self.subTest(path=path):
                candidate = unit("custom.service", WorkingDirectory=str(CHECKOUT), ExecStart=path)
                self.assertEqual(len(preflight.inspect_units([candidate], CHECKOUT, "llm")), 1)

    def test_detects_legacy_timer_alias_and_inconsistent_offsite_timers(self):
        backup, _ = official_timers()
        backup.update(UnitFileState="enabled-runtime", ActiveState="inactive", Triggers="other.service")
        alternate_timer = unit("old-pg.timer", Triggers=preflight.LEGACY_BACKUP)
        findings = preflight.inspect_units([backup, alternate_timer], CHECKOUT, "app")
        self.assertEqual(len(findings), 5)
        for text in ("old-pg.timer", "nicht dauerhaft aktiviert", "läuft nicht", "falscher Timer-Zielservice", "fehlt"):
            self.assertTrue(any(text in problem for problem in findings), text)

    def test_detects_nonpersistent_timers(self):
        backup, restore = official_timers()
        backup.update(Persistent="no")
        restore.update(TimersCalendar="")
        findings = preflight.inspect_units([backup, restore], CHECKOUT, "app")
        self.assertEqual(len(findings), 2)
        self.assertTrue(all("persistenter Kalender-Timer fehlt" in message for message in findings))

    def test_reads_enabled_and_running_units_without_starting_them(self):
        with mock.patch.object(preflight, "systemctl", side_effect=[
            "arsnova.service enabled enabled\nold.service disabled disabled\n"
            "arsnova-backup.timer disabled enabled\ngetty@.service enabled enabled\n",
            "running.service loaded active running Description\n",
            "Id=arsnova-backup.timer\n\nId=arsnova.service\n\nId=running.service\n",
        ]) as systemctl:
            self.assertEqual(len(preflight.read_units()), 3)
        self.assertEqual([call.args[0] for call in systemctl.call_args_list], [
            "list-unit-files", "list-units", "show",
        ])
        self.assertEqual(systemctl.call_args.args[-3:], (
            "arsnova-backup.timer", "arsnova.service", "running.service",
        ))

    def test_reads_enabled_or_running_timer_targets_once(self):
        stack = unit(
            "legacy-stack.service", enabled="static", active="inactive",
            Names="legacy-stack.service stack-alias.service",
        )
        observe = unit("observe.service", enabled="static", active="inactive")
        initial = [
            unit("armed.timer", active="inactive", Triggers="legacy-stack.service"),
            unit("running.timer", enabled="disabled", Triggers="legacy-stack.service observe.service"),
            unit("alias.timer", Triggers="stack-alias.service monitor-alias.service"),
            unit("arsnova-backup.timer", enabled="disabled", active="inactive", Triggers="ignored.service"),
            unit("monitor.service", Names="monitor.service monitor-alias.service"),
        ]

        def properties(units):
            return "\n\n".join(
                "\n".join(f"{key}={value}" for key, value in unit.items()) for unit in units
            )

        with mock.patch.object(preflight, "systemctl", side_effect=[
            "armed.timer enabled enabled\nalias.timer enabled enabled\n"
            "arsnova-backup.timer disabled enabled\nlegacy-stack.service static -\n",
            "running.timer loaded active waiting Timer\nmonitor.service loaded active running Monitor\n",
            properties(initial),
            properties([stack, observe, stack]),
        ]) as systemctl:
            units = preflight.read_units()

        self.assertEqual([call.args[0] for call in systemctl.call_args_list], [
            "list-unit-files", "list-units", "show", "show",
        ])
        self.assertEqual(systemctl.call_args.args[-4:], (
            "--", "legacy-stack.service", "observe.service", "stack-alias.service",
        ))
        self.assertEqual(units, [*initial, stack, observe])

    def test_detects_scheduled_inactive_stack_service_and_allows_other_targets(self):
        stack = unit(
            "legacy-stack.service", enabled="static", active="inactive",
            WorkingDirectory=str(CHECKOUT), ExecStart="/usr/bin/docker compose up -d",
            ExecStopPost="/usr/bin/docker compose down", Names="legacy-stack.service stack-alias.service",
        )
        observe = unit(
            "observe.service", enabled="static", active="inactive",
            WorkingDirectory=str(CHECKOUT), ExecStart="./scripts/prod-compose.sh ps",
        )
        outside = unit(
            "outside.service", enabled="static", active="inactive",
            WorkingDirectory="/srv/other", ExecStart="/usr/bin/docker compose up -d",
        )
        timers = [
            unit("legacy-stack.timer", active="inactive", Triggers="stack-alias.service"),
            unit("another-stack.timer", enabled="disabled", Triggers="legacy-stack.service"),
            unit("observe.timer", Triggers="observe.service"),
            unit("outside.timer", Triggers="outside.service"),
        ]
        findings = preflight.inspect_units([stack, observe, outside, *timers], CHECKOUT, "llm")
        self.assertEqual(len(findings), 1)
        self.assertIn("legacy-stack.service", findings[0])
        self.assertIn("(ExecStart, ExecStopPost)", findings[0])

        for timer in timers:
            timer.update(UnitFileState="disabled", ActiveState="inactive")
        self.assertEqual(preflight.inspect_units([stack, observe, outside, *timers], CHECKOUT, "llm"), [])

    def test_inventory_failure_and_deploy_lock_fail_with_safe_diagnostics(self):
        with tempfile.TemporaryDirectory() as checkout, mock.patch.object(
            sys, "argv", ["preflight", "--role", "app", "--app-dir", checkout],
        ):
            stderr = io.StringIO()
            with contextlib.redirect_stderr(stderr), mock.patch.object(
                preflight, "read_units", side_effect=subprocess.CalledProcessError(1, ["systemctl"], "secret"),
            ):
                self.assertEqual(preflight.main(), 2)
            self.assertIn("systemd-Inventar nicht lesbar", stderr.getvalue())
            self.assertNotIn("secret", stderr.getvalue())

            lock = Path(checkout) / ".arsnova-prod-operation.lock"
            lock.mkdir()
            with contextlib.redirect_stderr(stderr), mock.patch.object(
                preflight, "read_units", return_value=official_timers(),
            ):
                self.assertEqual(preflight.main(), 1)
            self.assertTrue(lock.is_dir())
            self.assertIn("Produktionsoperation gesperrt", stderr.getvalue())


if __name__ == "__main__":
    unittest.main()
