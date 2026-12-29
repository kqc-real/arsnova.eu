"""Abgleich der tatsächlich gespeicherten Konfiguration auch bei abweichender lokaler Docker-ID."""
import hashlib
import json
import sys
import tarfile

expected = sys.argv[1]
manifests = []
configs = set()
with tarfile.open(fileobj=sys.stdin.buffer, mode='r|*') as tar:
    for entry in tar:
        filename = entry.name.removeprefix('./')
        if not entry.isfile() or entry.size > 2**22:
            continue
        if filename == 'manifest.json':
            manifests = json.load(tar.extractfile(entry))
        elif filename in ('blobs/sha256/' + expected, expected + '.json'):
            blob = tar.extractfile(entry).read()
            config = json.loads(blob)
            if config['os'] == 'linux' and config['architecture'] == 'amd64':
                if hashlib.sha256(blob).hexdigest() == expected:
                    configs.add(filename)
if len(manifests) != 1 or manifests[0]['Config'].removeprefix('./') not in configs:
    sys.exit('Die Konfiguration entspricht nicht der geprüften AMD64-Version.')
print('OK Konfiguration im Docker-Archiv stimmt mit CI überein')
