"""Synchronize public MP4s without storing new video revisions in Git."""

import argparse
import json
import os
from pathlib import Path
import re
import shlex
import subprocess
import tempfile

from video_archive import digest, sync_archive, validate

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'apps/frontend/src/assets/videos'
STORE = ROOT.parent / 'arsnova-videos'
MANIFEST = ROOT / 'deploy/videos.json'
# Last snapshot before untracking MP4s. Only used for missing original files.
SNAPSHOT = 'a39e59359979b59213c198cb9e388480713196f6'
LEGACY_SNAPSHOT = 'fcaa7efb96a5c9989891263edeeab0325dc17633'
LEGACY_MANIFEST = ROOT / 'deploy/videos-legacy.json'


def inventory():
    names = sorted(
        p.relative_to(ASSETS).with_suffix('.mp4').as_posix() for p in ASSETS.glob('*/*.vtt')
    )
    if not names or any(not (ASSETS / n).with_suffix('.webp').is_file() for n in names):
        raise ValueError('Ungültiger Videoname oder fehlendes Poster')
    return names


def snapshot_reader(snapshot):
    ready = False

    def read(name):
        nonlocal ready
        # A squash merge may leave the original videos outside the server's main history.
        if (
            not ready
            and subprocess.run(
                ['git', 'cat-file', '-e', f'{snapshot}^{{commit}}'],
                cwd=ROOT,
                stderr=subprocess.DEVNULL,
                check=False,
            ).returncode
        ):
            if os.environ.get('ARSNOVA_PILOT_OFFLINE') == 'true':
                raise ValueError('Lokaler Video-Stand fehlt, kein Netzabruf in der Zielprobe.')
            print(f'Videoarchiv: hole einmalig den ursprünglichen Stand {snapshot}.', flush=True)
            fetch = subprocess.run(
                ['git', 'fetch', '--no-tags', '--no-write-fetch-head', 'origin', snapshot],
                cwd=ROOT,
                check=False,
            )
            if fetch.returncode:
                raise ValueError(
                    f'Video-Commit nicht erreichbar. {name} aus dem Archiv bereitstellen.'
                )
        ready = True
        result = subprocess.run(
            ['git', 'show', f'{snapshot}:apps/frontend/src/assets/videos/{name}'],
            cwd=ROOT,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=False,
        )
        if result.returncode:
            raise ValueError(f'{name} fehlt. Videoarchiv mit --source angeben.')
        return result.stdout

    return read


def save_retirement(state, pending):
    with tempfile.NamedTemporaryFile(mode='w', dir=state.parent, delete=False) as tmp:
        try:
            json.dump(pending, tmp, sort_keys=True)
            tmp.flush()
            os.replace(tmp.name, state)
        finally:
            Path(tmp.name).unlink(missing_ok=True)


def protect_reactivated(state, manifest):
    # Deploy and rollback run under the operation lock. An SSH upload may
    # prevent later pruning but cannot block invalidation of these timers.
    if not state.exists():
        return
    retired = json.loads(state.read_text())
    if not isinstance(retired, dict):
        raise ValueError('Ungültige Fristen im Videoarchiv')
    if retired.keys() & manifest.keys():
        save_retirement(state, {k: v for k, v in retired.items() if k not in manifest})


def archive_sidecars(manifest):
    # Keep the current release's captions and posters before a later
    # checkout removes them. The image remains authoritative while active.
    files = {}
    for name in manifest:
        for ext in ('.vtt', '.webp'):
            key = Path(name).with_suffix(ext).as_posix()
            files[key] = digest((ASSETS / key).read_bytes())
    sync_archive(
        STORE,
        files,
        lambda name: (ASSETS / name).read_bytes(),
        public=True,
        sidecars=True,
        refresh_sidecars=True,
    )


def import_predecessors():
    # Do not resurrect expired versions on subsequent releases.
    marker = STORE / f'.imported-{LEGACY_SNAPSHOT}'
    if marker.is_file():
        return
    files = json.loads(LEGACY_MANIFEST.read_text())
    sync_archive(STORE, files, snapshot_reader(LEGACY_SNAPSHOT), public=True, sidecars=True)
    marker.touch(exist_ok=False)


def sync(target, source, manifest):
    read = snapshot_reader(SNAPSHOT)

    def load(name):
        if source:
            return (source / name).read_bytes()
        if target == ASSETS and (STORE / name).is_file():
            return (STORE / name).read_bytes()
        return read(name)

    sync_archive(target, manifest, load, public=target == STORE)


def update_manifest(names, dry_run=False):
    previous = json.loads(MANIFEST.read_text())
    files = {}
    for name in names:
        data = (ASSETS / name).read_bytes()
        if data[4:8] != b'ftyp':
            raise ValueError(f'Keine MP4: {name}')
        files[name] = digest(data)
        if name in previous and previous[name] != files[name]:
            raise ValueError(f'Neue Versionsnummer für geändertes Video erforderlich: {name}')
    validate(files)
    if not dry_run:
        MANIFEST.write_text(json.dumps(files, indent=2) + '\n')
    return files


def publish_targets():
    config = subprocess.run(
        ['git', 'config', '--local', '--get', 'arsnova.videoTargets'],
        cwd=ROOT,
        stdout=subprocess.PIPE,
        text=True,
        check=False,
    )
    targets = config.stdout.split()
    if (
        config.returncode
        or not targets
        or not all(re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9_.-]*', host) for host in targets)
    ):
        raise ValueError(
            "SSH-Aliase setzen: git config --local arsnova.videoTargets 'arsnova arsnova-click'"
        )
    return targets


def transfer(command, manifest):
    # The receiver asks for one missing file at a time, then acknowledges the inventory.
    sent = set()
    with subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE) as proc:
        proc.stdin.write((json.dumps(manifest) + '\n').encode())
        proc.stdin.flush()
        for line in proc.stdout:
            name = line.decode().rstrip('\n')
            if name == 'OK':
                proc.stdin.close()
                if proc.wait() == 0:
                    return len(sent)
                break
            if name not in manifest or name in sent:
                raise ValueError(f'Unerwartete Antwort vom Videoserver: {name}')
            data = (STORE / name).read_bytes()
            proc.stdin.write(f'{len(data)}\n'.encode())
            proc.stdin.write(data)
            proc.stdin.flush()
            sent.add(name)
    raise ValueError('Keine Bestätigung des Videoarchivs erhalten.')


def publish(targets, manifest):
    receiver = Path(__file__).with_name('video_archive.py').read_text()
    remote = 'python3 -I -c ' + shlex.quote(receiver) + ' /home/deploy/arsnova-videos'
    for host in targets:
        print(f'{host}: Videoarchiv prüfen und ergänzen …', flush=True)
        try:
            count = transfer(
                [
                    'ssh',
                    '-T',
                    '-o',
                    'BatchMode=yes',
                    '-o',
                    'ConnectTimeout=15',
                    '-o',
                    'ServerAliveInterval=15',
                    host,
                    remote,
                ],
                manifest,
            )
        except (OSError, ValueError) as error:
            raise ValueError(
                f'{host}: {error} SSH-Zugang und Schreibrechte prüfen, dann erneut ausführen.'
            ) from error
        print(f'{host}: {count} hochgeladen, {len(manifest)} geprüft.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, help='Lokales Videoarchiv')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--server', action='store_true', help='Serverbestand ergänzen und prüfen')
    mode.add_argument('--update', action='store_true', help='Manifest aus lokalen MP4s erneuern')
    mode.add_argument('--check', action='store_true', help='Manifest und Begleitdateien prüfen')
    mode.add_argument('--publish', action='store_true', help='Videoarchiv über SSH veröffentlichen')
    parser.add_argument('--dry-run', action='store_true', help='Nur lokal prüfen, nichts ändern')
    args = parser.parse_args()
    if args.dry_run and not args.publish:
        parser.error('--dry-run erfordert --publish')
    if args.publish:
        if args.source:
            parser.error('--publish verwendet ausschließlich die lokalen Projektvideos')
        targets = publish_targets()
    names = inventory()
    if args.publish or args.update:
        manifest = update_manifest(names, args.dry_run)
    else:
        manifest = json.loads(MANIFEST.read_text())
        validate(manifest)
        if sorted(manifest) != names:
            raise ValueError('Videomanifest passt nicht zu den Untertiteln')
    if args.dry_run:
        print('Lokaler Test ohne SSH oder Änderungen. Ziele:', ', '.join(targets))
    elif args.server or args.publish:
        os.umask(0o022)
        sync(STORE, ASSETS if args.publish else args.source, manifest)
        if args.server:
            import_predecessors()
            archive_sidecars(manifest)
            protect_reactivated(ROOT / '.deploy-state/video-retirement.json', manifest)
        else:
            publish(targets, manifest)
    elif not (args.check or args.update):
        sync(ASSETS, args.source, manifest)
    print(f'{len(names)} Videoeinträge geprüft.')


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError) as error:
        raise SystemExit(str(error)) from error
