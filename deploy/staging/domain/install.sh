#!/usr/bin/env bash
# Run only on the Debian staging host, from a reviewed root-owned directory.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
site=/etc/nginx/sites-available/arsnova-click
state=/var/lib/arsnova-domain
target=staging.arsnova.eu
envfile=/home/deploy/arsnova.eu/.env.production
auth=/etc/nginx/arsnova-staging.htpasswd
challenge=/etc/nginx/conf.d/arsnova-stage-acme.conf
[[ $EUID = 0 && $(uname -m) = x86_64 ]] || { echo 'Nur als root auf dem Staging-Server.' >&2; exit 1; }
[[ $(timedatectl show -p Timezone --value) = Europe/Berlin ]]
[[ $(readlink -f /etc/nginx/sites-enabled/arsnova-click) = "$site" ]]
install -d -m 700 "$state"
exec 9>"$state/lock"
flock -n 9
reload() { nginx -t && systemctl reload nginx; }
case "${1:-}" in
  prepare)
    [[ ! -e "$state/active" && ! -e "$auth" && ! -e "$challenge" ]]
    python3 - "$target" <<'PY'
import socket, subprocess, sys
def addresses(host):
    return {row[4][0] for row in socket.getaddrinfo(host, 443)}
local = set(subprocess.check_output(['hostname', '-I'], text=True).split())
target = addresses(sys.argv[1])
if target != addresses('arsnova.click') or not target <= local or len(target) != 2:
    sys.exit('DNS für staging.arsnova.eu noch nicht bereit.')
PY
    runuser -u deploy -- cat "$envfile" >"$state/original.env"
    grep -Eq '^PUBLIC_FRONTEND_URL=https://arsnova\.click/?$' "$state/original.env" || { echo 'Unerwartete PUBLIC_FRONTEND_URL'; exit 1; }
    ! grep -q '^STAGING_SMOKE_PASSWORD=' "$state/original.env" || exit 1
    if [[ ! -s /etc/letsencrypt/live/$target/fullchain.pem ]]; then
      cat >"$challenge" <<'CONF'
server {
    listen 80;
    listen [::]:80;
    server_name staging.arsnova.eu;
    location ^~ /.well-known/acme-challenge/ { root /var/www/certbot; }
    location / { return 404; }
}
CONF
      trap 'rm -f "$challenge"; reload' EXIT
      reload
      certbot certonly --non-interactive --webroot -w /var/www/certbot -d "$target"
      rm -f "$challenge"
      reload
      trap - EXIT
    fi
    echo 'Neues Passwort für das Testkonto staging zweimal eingeben.'
    tester=$(openssl passwd -6)
    [[ -n "$tester" ]]
    smoke=$(openssl rand -hex 32)
    smoke_hash=$(printf '%s' "$smoke" | openssl passwd -6 -stdin)
    printf 'staging:%s\nsmoke:%s\n' "$tester" "$smoke_hash" >"$state/users"
    cp -p "$site" "$state/original.conf"
    {
      sed 's|^PUBLIC_FRONTEND_URL=.*|PUBLIC_FRONTEND_URL=https://staging.arsnova.eu|' "$state/original.env"
      printf '\nSTAGING_SMOKE_PASSWORD=%s\n' "$smoke"
    } | runuser -u deploy -- sh -ec 'umask 077; tmp=$(mktemp "$1.XXXXXX"); cat >"$tmp"; mv "$tmp" "$1"' sh "$envfile"
    install -m 640 -g www-data "$state/users" "$auth"
    cat >"$challenge" <<'CONF'
server {
    listen 80;
    listen [::]:80;
    server_name staging.arsnova.eu;
    location ^~ /.well-known/acme-challenge/ { root /var/www/certbot; }
    location / { return 301 https://staging.arsnova.eu/; }
}
server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name staging.arsnova.eu;
    ssl_certificate /etc/letsencrypt/live/staging.arsnova.eu/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/staging.arsnova.eu/privkey.pem;
    add_header X-Robots-Tag "noindex, nofollow" always;
    return 503;
}
CONF
    reload
    echo 'Vorbereitet. Jetzt den geprüften Release ausrollen und dann activate ausführen.'
    ;;
  activate)
    [[ -s "$auth" && ! -e "$state/active" && ! -e /var/www/arsnova-export ]]
    cmp "$state/original.conf" "$site"
    docker exec arsnova-v3-app node -e 'process.exit(process.env.PUBLIC_FRONTEND_URL==="https://staging.arsnova.eu" && !!process.env.STAGING_SMOKE_PASSWORD ? 0 : 1)'
    tmp=$(mktemp -d "$state/work.XXXXXX")
    docker cp arsnova-v3-app:/app/apps/frontend/dist "$tmp/dist"
    start=$(date +%F)
    python3 render.py "$start" "$tmp/dist" "$tmp/output"
    chmod -R u=rwX,go=rX "$tmp/output/export"
    install -m 644 proxy.conf /etc/nginx/snippets/arsnova-stage-proxy.conf
    mv "$tmp/output/export" /var/www/arsnova-export
    restore() {
      mv "$state/maintenance.conf" "$challenge"
      cp -p "$state/original.conf" "$site"
      reload
      mv /var/www/arsnova-export "$tmp/output/export"
    }
    mv "$challenge" "$state/maintenance.conf"
    trap restore EXIT
    install -m 644 "$tmp/output/site.conf" "$site"
    reload
    sleep 2
    for route in /de/ /trpc/health.check /trpc-ws /yjs-ws/example; do
      [[ $(curl -sS -o /dev/null -w '%{http_code}' "https://$target$route") = 401 ]]
    done
    curl -fsS https://arsnova.click/de/ >"$tmp/check.html"
    grep -q 'name="arsnova-export-until"' "$tmp/check.html"
    [[ $(curl -sS -o /dev/null -w '%{http_code}' https://arsnova.click/trpc/health.check) = 404 ]]
    docker exec -i arsnova-v3-app node --input-type=module - "https://$target" --verify-instance-create-policy < verify-production-serving.mjs
    printf '%s\n' "$start" >"$state/active"
    trap - EXIT
    echo 'Aktiv. Jetzt STAGING_DOMAIN_ACTIVE im GitHub-Environment production-amd64 auf true setzen.'
    ;;
  *) echo 'install.sh prepare | activate' >&2; exit 2 ;;
esac
