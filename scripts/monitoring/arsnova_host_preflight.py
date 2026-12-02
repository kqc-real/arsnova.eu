#!/usr/bin/env python3
"""Read-only systemd checks for planned maintenance and recurring monitoring."""

import argparse
import os
from pathlib import Path
import re
import subprocess
import sys

OFFSITE_TIMERS = {
    "arsnova-backup.timer": "arsnova-backup.service",
    "arsnova-restore-check.timer": "arsnova-restore-check.service",
}
LEGACY_TIMER = "arsnova-pg-backup.timer"
LEGACY_BACKUP = "arsnova-pg-backup.service"
LEGACY_START_UNITS = {"arsnova.service", "arsnova-llm.service", "arsnova-open-weight-llm.service"}
ENABLED = {"enabled", "enabled-runtime", "generated"}
ACTIVE = {"active", "activating", "reloading", "deactivating"}
LIFECYCLE_FIELDS = ("ExecStartPre", "ExecStart", "ExecStartPost", "ExecStop", "ExecStopPost")
PROPERTIES = (
    "Id", "Names", "WorkingDirectory", "UnitFileState", "ActiveState",
    "LoadState", "Triggers", "Persistent", "TimersCalendar", *LIFECYCLE_FIELDS,
)
COMPOSE = re.compile(
    r"\bdocker(?:\s+|-)compose\b|\bprod-compose\.(?:sh|mjs)\b"
    r"|\bnpm\s+(?:run|run-script)\s+llm:prod\b"
)
COMPOSE_ACTION = re.compile(r"(?:^|\s)(?:create|up|down|start|stop|restart|kill|rm)(?=[\s;\x22\x27]|$)")
PROD_COMPOSE_FILE = re.compile(r"\bdocker-compose\.(?:prod|llm)\.yml\b")
STACK_WRAPPER = re.compile(
    r"\bdeploy\.sh\b|\bprod-replicas\.sh\s+(?:up|enable-third|rollback|drain)\b"
    r"|\bprod-text-sidecars\.sh\s+(?:apply|--rollback|--recover)\b"
)
UNIT_NAME = re.compile(r"[a-zA-Z0-9_.@:\\-]+\.(?:service|timer)")


def systemctl(*args):
    return subprocess.run(
        ["systemctl", *args],
        check=True,
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        env={**os.environ, "LC_ALL": "C", "SYSTEMD_COLORS": "0"},
        timeout=30,
    ).stdout


def read_units():
    options = ("--type=service,timer", "--no-legend", "--no-pager", "--plain")
    installed = systemctl("list-unit-files", *options)
    active = systemctl("list-units", "--state=active,activating,reloading,deactivating", *options)
    names = {
        row[0] for line in active.splitlines()
        if (row := line.split()) and UNIT_NAME.fullmatch(row[0])
    }
    watched_timers = set(OFFSITE_TIMERS) | {LEGACY_TIMER}
    # Uninstantiated templates cannot be read with show. Running instances
    # already appear in list-units.
    for line in installed.splitlines():
        row = line.split()
        if len(row) >= 2 and UNIT_NAME.fullmatch(row[0]) and "@." not in row[0]:
            if row[1] in ENABLED or row[0] in watched_timers:
                names.add(row[0])
    units = read_unit_properties(names)
    known_names = {name for unit in units for name in unit_names(unit)}
    units.extend(read_unit_properties(timer_targets(units) - known_names))
    return list({unit["Id"]: unit for unit in units}.values())


def read_unit_properties(names):
    if not names:
        return []
    # Exec* metadata can contain credentials. Only report the matched field names.
    output = systemctl(
        "show", "--all", *(f"--property={field}" for field in PROPERTIES), "--", *sorted(names)
    )
    units = [
        dict(line.split("=", 1) for line in block.splitlines())
        for block in output.strip().split("\n\n")
    ]
    if not all("Id" in unit for unit in units):
        raise ValueError("Invalid systemctl show response")
    return units


def unit_names(unit):
    return {unit["Id"], *unit.get("Names", "").split()}


def is_enabled_or_active(unit):
    return unit.get("UnitFileState") in ENABLED or unit.get("ActiveState") in ACTIVE


def timer_targets(units):
    return {
        target
        for unit in units
        if unit["Id"].endswith(".timer") and is_enabled_or_active(unit)
        for target in unit.get("Triggers", "").split()
        if target.endswith(".service") and UNIT_NAME.fullmatch(target)
    }


def deployment_command(unit, checkout):
    directory = unit.get("WorkingDirectory", "").removeprefix("-").lstrip("!")
    working_dir = Path(directory).resolve() if directory.startswith("/") else None
    checkout_unit = working_dir is not None and working_dir.is_relative_to(checkout)
    known_unit = bool(LEGACY_START_UNITS & unit_names(unit))
    checkout_reference = re.compile(rf"{re.escape(str(checkout))}(?=[/\s;\x22\x27]|$)")
    return [
        field for field in LIFECYCLE_FIELDS
        if (command := unit.get(field, ""))
        and (
            checkout_unit or known_unit or checkout_reference.search(command)
            or PROD_COMPOSE_FILE.search(command)
        )
        and (
            (COMPOSE.search(command) and COMPOSE_ACTION.search(command))
            or STACK_WRAPPER.search(command)
        )
    ]


def inspect_units(units, checkout, role):
    findings = []
    by_name = {}
    scheduled_services = timer_targets(units)
    for unit in units:
        unit_id = unit["Id"]
        if not UNIT_NAME.fullmatch(unit_id):
            raise ValueError("Invalid systemd unit name")
        names = unit_names(unit)
        for name in names:
            by_name[name] = unit
        enabled_or_active = is_enabled_or_active(unit)
        if unit_id.endswith(".service"):
            if (enabled_or_active or names & scheduled_services) and (
                fields := deployment_command(unit, checkout)
            ):
                findings.append(
                    f"{unit_id}: konkurrierende Stack-Verwaltung ({', '.join(fields)}). "
                    "Unit und Drop-ins prüfen. Vor einem Stop ExecStop und ExecStopPost prüfen."
                )
        elif enabled_or_active and (
            LEGACY_TIMER in names or LEGACY_BACKUP in unit.get("Triggers", "").split()
        ):
            findings.append(
                f"{unit_id}: alter PG-Backup-Timer ist aktiviert oder läuft. "
                "Offsite-Backup und isolierten Restore prüfen und über Ablösung entscheiden."
            )

    if role == "app":
        for name, service in OFFSITE_TIMERS.items():
            unit = by_name.get(name, {})
            if unit.get("LoadState") != "loaded":
                findings.append(f"{name}: offizieller Timer fehlt oder konnte nicht geladen werden.")
                continue
            if unit.get("UnitFileState") != "enabled":
                findings.append(f"{name}: offizieller Timer ist für den nächsten Boot nicht dauerhaft aktiviert.")
            if unit.get("ActiveState") != "active":
                findings.append(f"{name}: offizieller Timer läuft nicht.")
            if unit.get("Persistent") != "yes" or not unit.get("TimersCalendar"):
                findings.append(f"{name}: persistenter Kalender-Timer fehlt.")
            if unit.get("Triggers", "").split() != [service]:
                findings.append(f"{name}: falscher Timer-Zielservice, erwartet wird {service}.")
    return findings


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--role", choices=("app", "llm"), required=True)
    parser.add_argument("--app-dir", type=Path, required=True, help="Checkout des jeweiligen Hosts")
    args = parser.parse_args()
    checkout = args.app_dir.resolve()
    if not checkout.is_dir():
        print("Preflight fehlgeschlagen: Checkout nicht gefunden.", file=sys.stderr)
        return 2
    try:
        problems = inspect_units(read_units(), checkout, args.role)
    except (OSError, ValueError, subprocess.SubprocessError):
        print("Preflight fehlgeschlagen: systemd-Inventar nicht lesbar.", file=sys.stderr)
        return 2
    if args.role == "app" and (checkout / ".arsnova-prod-operation.lock").exists():
        problems.append("Produktionsoperation gesperrt. Laufenden Deploy oder Seitenwagenwechsel klären.")
    for problem in problems:
        print(problem, file=sys.stderr)
    if not problems:
        print("Keine konkurrierende Stack-Unit oder widersprüchliche Backup-Timer gefunden.")
    return int(bool(problems))


if __name__ == "__main__":
    sys.exit(main())
