#!/bin/sh
# Nur im isolierten CI-Container als root ausführen, um auch /root zu prüfen.
set -eu

for command_name in npm npx corepack yarn yarnpkg; do
  if command -v "$command_name" >/dev/null; then
    echo "Unerwarteter Paketmanager im PATH: $command_name" >&2
    exit 1
  fi
done

# Auch nicht mehr auflösbare Symlinks und übrig gebliebene Installationen erkennen.
for path in /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
  /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-v* \
  /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack; do
  if [ -e "$path" ] || [ -L "$path" ]; then
    echo "Unerwarteter Paketmanager-Pfad: $path" >&2
    exit 1
  fi
done

privileged=$(find / -xdev -type f -perm /6000 -print)
if [ -n "$privileged" ]; then
  printf 'SUID-/SGID-Dateien im App-Image:\n%s\n' "$privileged" >&2
  exit 1
fi
echo 'App-Image ohne Node-Paketmanager und SUID-/SGID-Dateien geprüft.'
