"""Shared immutable video storage. The publisher runs this module over SSH."""

from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import tempfile


def digest(data):
    return hashlib.sha256(data).hexdigest()


def validate(manifest, *, sidecars=False):
    for name, checksum in manifest.items():
        suffix = r'(?:mp4|vtt|webp)' if sidecars else 'mp4'
        if not re.fullmatch(r'[a-z-]+/[a-z0-9-]+-v[1-9][0-9]*\.' + suffix, name):
            raise ValueError(f'Ungültiger Videoname: {name}')
        if not re.fullmatch('[a-f0-9]{64}', checksum):
            raise ValueError(f'Ungültige Prüfsumme: {name}')


def sync_archive(target, manifest, load, public=False, *, sidecars=False, refresh_sidecars=False):
    validate(manifest, sidecars=sidecars)
    if target.is_symlink():
        raise ValueError(f'Kein Symlink erlaubt: {target}')
    missing = []
    refresh = set()
    for name, expected in manifest.items():
        dest = target / name
        if dest.parent.is_symlink() or dest.is_symlink():
            raise ValueError(f'Kein Symlink erlaubt: {dest}')
        if not dest.exists():
            missing.append(name)
        elif digest(dest.read_bytes()) != expected:
            if not refresh_sidecars or dest.suffix not in ('.vtt', '.webp'):
                raise ValueError(f'Prüfsumme falsch, Datei nicht überschrieben: {dest}')
            refresh.add(name)
            missing.append(name)

    for name in missing:
        dest = target / name
        data = load(name)
        if not data or digest(data) != manifest[name]:
            raise ValueError(f'Falsche Quelldatei: {name}')
        dest.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=dest.parent, delete=False) as tmp:
            try:
                tmp.write(data)
                tmp.flush()
                os.chmod(tmp.name, 0o644)
                if name in refresh:
                    # Only tracked captions and posters may change in place.
                    os.replace(tmp.name, dest)
                else:
                    # Never overwrite a concurrently published MP4.
                    os.link(tmp.name, dest)
            finally:
                Path(tmp.name).unlink(missing_ok=True)

    if public:
        for name in manifest:
            file = target / name
            traversable = all(d.stat().st_mode & 0o001 for d in (target, file.parent))
            if not traversable or not file.stat().st_mode & 0o004:
                raise ValueError(f'Video im Container nicht lesbar: {file}')


@contextmanager
def archive_lock(target):
    # Only the Linux server receiver and release cleanup share this lock.
    import fcntl

    fd = os.open(target, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield
    finally:
        os.close(fd)


def receive(target):
    stream = sys.stdin.buffer
    manifest = json.loads(stream.readline())

    def request(name):
        print(name, flush=True)
        size = int(stream.readline())
        data = stream.read(size)
        if len(data) != size:
            raise ValueError(f'Übertragung unterbrochen: {name}')
        return data

    os.umask(0o022)
    target.mkdir(exist_ok=True, parents=True)
    with archive_lock(target):
        sync_archive(target, manifest, request, public=True)
    print('OK', flush=True)


if __name__ == '__main__':
    try:
        receive(Path(sys.argv[1]))
    except (OSError, ValueError) as error:
        raise SystemExit(str(error)) from error
