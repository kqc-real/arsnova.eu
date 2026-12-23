"""Expire superseded server videos only after a successful production release."""

import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import tempfile
import time

from video_archive import archive_lock, validate
from videos import ROOT, STORE

GRACE = 30 * 24 * 60 * 60
VERSION = re.compile(r'([a-z-]+/[a-z0-9-]+)-v([1-9][0-9]*)\.mp4')


def release_manifest(sha):
    if not re.fullmatch('[a-f0-9]{40}', sha):
        raise ValueError('Ungültiger Release-Commit')
    data = subprocess.check_output(['git', 'show', f'{sha}:deploy/videos.json'], cwd=ROOT)
    manifest = json.loads(data)
    if not isinstance(manifest, dict) or not manifest:
        raise ValueError(f'Kein gültiges Videomanifest für {sha}')
    validate(manifest)
    return manifest


def prune(store, state, current, rollback, now):
    if store.is_symlink() or not store.is_dir():
        raise ValueError('Ungültiges Serverarchiv')
    active = {}
    for name in current:
        series, version = VERSION.fullmatch(name).groups()
        if series in active:
            raise ValueError(f'Mehrere aktive Versionen für {series}')
        active[series] = int(version)
    for name in current.keys() | rollback.keys():
        file = store / name
        if file.parent.is_symlink() or file.is_symlink() or not file.is_file():
            raise ValueError(f'Geschütztes Video fehlt oder ist verlinkt: {name}')

    # Never infer retirement from an old upload timestamp alone.
    retired = json.loads(state.read_text()) if state.exists() else {}
    if not isinstance(retired, dict) or any(type(t) is not int or t <= 0 for t in retired.values()):
        raise ValueError('Ungültige Fristen im Videoarchiv')
    pending = {}
    candidates = []
    for series, version in active.items():
        older = {}
        for file in store.glob(f'{series}-v*.mp4'):
            name = file.relative_to(store).as_posix()
            match = VERSION.fullmatch(name)
            if not match or match[1] != series or int(match[2]) >= version:
                continue
            info = file.lstat()
            if stat.S_ISREG(info.st_mode):
                older[int(match[2])] = (name, info)
        previous = max(older, default=None)
        for number, (name, info) in older.items():
            # Manual rollback can reactivate a file without running prune.
            since = now if name in rollback else max(retired.get(name, now), int(info.st_mtime))
            pending[name] = since
            if number != previous and name not in rollback and now - since >= GRACE:
                candidates.append((name, info))

    for name, info in candidates:
        file = store / name
        if not os.path.samestat(info, file.lstat()):
            raise ValueError(f'Datei während der Prüfung gewechselt: {name}')
        for suffix in ('.vtt', '.webp'):
            sidecar = file.with_suffix(suffix)
            if not sidecar.is_symlink() and sidecar.is_file():
                sidecar.unlink()
        file.unlink()
        del pending[name]
        print(f'Videoarchiv entfernt {name} ({info.st_size} Bytes)', flush=True)

    with tempfile.NamedTemporaryFile(mode='w', dir=state.parent, delete=False) as tmp:
        try:
            json.dump(pending, tmp, sort_keys=True)
            tmp.flush()
            os.replace(tmp.name, state)
        finally:
            Path(tmp.name).unlink(missing_ok=True)
    print(f'Videoarchiv geprüft. {len(candidates)} alte Fassungen entfernt.')


def main():
    lock = ROOT / '.arsnova-prod-operation.lock/release-pid'
    if ROOT != Path('/home/deploy/arsnova.eu') or lock.read_text().strip() != str(os.getppid()):
        raise ValueError('Bereinigung nur im gesperrten Produktionsrelease zulässig')
    current, rollback = (release_manifest(sha) for sha in sys.argv[1:])
    with archive_lock(STORE):
        prune(
            STORE, ROOT / '.deploy-state/video-retirement.json', current, rollback, int(time.time())
        )


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        raise SystemExit(str(error)) from error
