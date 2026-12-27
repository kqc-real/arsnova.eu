"""Install a single command-bound OpenSSH key on the video server."""

import base64
import fcntl
import os
from pathlib import Path
import sys

HOME = Path('/home/deploy')
RECEIVER = HOME / 'arsnova.eu/scripts/video_archive.py'
STORE = HOME / 'arsnova-videos'


def install(directory, key):
    blob = base64.b64decode(key, validate=True)
    if (
        len(blob) != 51
        or not blob.startswith(b'\x00\x00\x00\x0bssh-ed25519\x00\x00\x00\x20')
        or base64.b64encode(blob).decode() != key
    ):
        raise ValueError('Ungültiger Ed25519-Schlüssel')
    entry = f'restrict,command="/usr/bin/python3 -I {RECEIVER} {STORE}" ssh-ed25519 {key} arsnova-click-video'
    if directory.is_symlink() or directory.stat().st_uid != os.getuid():
        raise ValueError('Unsicheres SSH-Verzeichnis')
    path = directory / 'authorized_keys'
    fd = os.open(path, os.O_RDWR | os.O_APPEND | os.O_NOFOLLOW, 0)
    with os.fdopen(fd, 'a+b') as file:
        fcntl.flock(file, fcntl.LOCK_EX)
        file.seek(0)
        data = file.read()
        matches = [line for line in data.splitlines() if key.encode() in line.split()]
        if matches and matches != [entry.encode()]:
            raise ValueError('Schlüssel bereits mit anderen Rechten vorhanden')
        if not matches:
            file.write((b'' if data.endswith(b'\n') else b'\n') + entry.encode() + b'\n')
            file.flush()
            os.fsync(file.fileno())


if __name__ == '__main__':
    if (
        Path.home() != HOME
        or not RECEIVER.is_file()
        or not STORE.is_dir()
        or not os.access(STORE, os.W_OK)
    ):
        raise SystemExit('Videoempfänger oder Schreibrecht fehlt')
    install(HOME / '.ssh', sys.argv[1])
    print('Videozugang eingerichtet.')
