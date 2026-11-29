#!/usr/bin/env bash
# macOS: Produktions-Build aller Locales, Host-spaCy-Sidecar, Seed für Freitext, Q&A und Moderationskompass.
#
# Docker-Volume /run/spacy/nlp.sock ist für Host-npm auf macOS nicht erreichbar.
# Dieses Skript räumt lokale Build-Artefakte und alte arsnova-Images auf,
# baut npm run build:prod (de/en/fr/es/it), startet start:prod plus Sidecar
# und serve:localize:api auf Port 4200 (kein ng serve).
#
# Usage:
#   npm run spacy:macos-dev
#   npm run spacy:macos-dev -- --code ABC123 --yes
#   SESSION_CODE=ABC123 npm run spacy:macos-dev -- --yes --skip-clean --skip-build
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SOCKET="${NLP_SOCKET_PATH:-/tmp/arsnova-nlp.sock}"
SIDECAR_LOG="${NLP_SIDECAR_LOG:-/tmp/arsnova-nlp-sidecar.log}"
SIDECAR_PID_FILE="${NLP_SIDECAR_PID_FILE:-/tmp/arsnova-nlp-sidecar.pid}"
BACKEND_LOG="${NLP_BACKEND_LOG:-/tmp/arsnova-backend-nlp.log}"
FRONTEND_LOG="${NLP_FRONTEND_LOG:-/tmp/arsnova-frontend-localize.log}"
VENV_DIR="${NLP_VENV:-}"
TIMEOUT_MS="${NLP_TIMEOUT_MS:-15000}"

CODE=""
YES=0
DRY_RUN=0
KEEP_BACKEND=0
APPEND_QA=0
SKIP_CLEAN=0
SKIP_BUILD=0
HELP=0
PYTHON_BIN=""

fail() {
  printf 'Fehler: %s\n' "$*" >&2
  exit 1
}

info() {
  printf '>>> %s\n' "$*"
}

print_usage() {
  cat <<'EOF'
macOS-Helfer: Clean, Produktions-Build aller Locales, spaCy-Sidecar, Seeds (Wortwolke + Moderationskompass 8.9a)

WICHTIG — Demo-Quiz als Host, nicht als Voter:
  Nach dem Start eine Host-Session mit dem Demo-Quiz (Praxis-Showcase) anlegen.
  Den Host-Tab offen lassen (/session/CODE/host). Den Code nur ins Terminal
  schreiben — nicht auf der Startseite eingeben (sonst landest du als Voter).
  Im Quizkanal die Freitextfrage anzeigen (DE: „Was hilft dir beim Lernen?“).
  Ohne diese Freitextfrage kann seed:session-votes die Wortwolke nicht befüllen.

  Locales zum Experimentieren (kein ng serve; lokalisierter Dist):
    http://localhost:4200/de/   http://localhost:4200/en/
    http://localhost:4200/fr/   http://localhost:4200/es/
    http://localhost:4200/it/
  Gleicher Build auch unter http://localhost:3000/{de,en,fr,es,it}/
  Sprachformen glätten in de/en/fr/es/it.

Usage:
  npm run spacy:macos-dev
  npm run spacy:macos-dev -- --code ABC123 --yes
  SESSION_CODE=ABC123 npm run spacy:macos-dev -- --yes --skip-clean --skip-build

Optionen:
  --code <CODE>     6-stelliger Session-Code (sonst Abfrage nach dem Start)
  --yes             Hinweis bestätigen, ohne auf Enter zu warten
  --dry-run         Stack starten, Seeds nur prüfen, nichts schreiben
  --skip-clean      Dist, Caches und Docker-Images nicht löschen
  --skip-build      npm run build:prod überspringen (vollständiger Dist:
                    de/en/fr/es/it unter apps/frontend/dist/browser plus
                    apps/backend/dist/index.js). Ein ng serve reicht nicht.
  --keep-backend    start:prod nicht neu starten
  --append-qa       Q&A-Fragen anhängen statt ersetzen
  --help            Diese Hilfe

Ablauf:
  1. Aufräumen: free-dev-ports, npm run clean:generated, spaCy-Container,
     lokale arsnova-/spaCy-Images, baumelnde Docker-Images (Postgres/Redis
     und ihre Volumes bleiben).
  2. docker:up:dev (Postgres/Redis), prisma:migrate, Host-Sidecar auf /tmp/arsnova-nlp.sock
  3. npm run build:prod (shared-types, Backend, Frontend de/en/fr/es/it)
  4. NLP_ENABLED in .env, npm run start:prod
  5. serve:localize:api auf Port 4200 (lokalisierter Dist + API-Proxy)
  6. seed:session-votes (Freitext), seed:qa-forum (Default: ersetzen),
     seed:moderation-compass (alle Host-Signale 8.9a: Q&A-Status/Scores,
     Quiz-Ergebnisse, Tempo)
EOF
}

normalize_code() {
  printf '%s' "$1" | tr -d '[:space:]' | tr '[:lower:]' '[:upper:]'
}

is_session_code() {
  [[ "$1" =~ ^[A-Z0-9]{6}$ ]]
}

parse_args() {
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --help | -h)
        HELP=1
        shift
        ;;
      --yes | -y)
        YES=1
        shift
        ;;
      --dry-run)
        DRY_RUN=1
        shift
        ;;
      --skip-clean)
        SKIP_CLEAN=1
        shift
        ;;
      --skip-build)
        SKIP_BUILD=1
        shift
        ;;
      --keep-backend)
        KEEP_BACKEND=1
        shift
        ;;
      --append-qa)
        APPEND_QA=1
        shift
        ;;
      --code)
        [[ $# -ge 2 ]] || fail "--code erwartet einen Session-Code."
        CODE="$(normalize_code "$2")"
        shift 2
        ;;
      --code=*)
        CODE="$(normalize_code "${1#--code=}")"
        shift
        ;;
      *)
        fail "Unbekannte Option: $1 (siehe --help)"
        ;;
    esac
  done
}

require_macos() {
  local uname_s
  uname_s="$(uname -s)"
  [[ "$uname_s" == "Darwin" ]] || fail \
    "Dieses Skript ist für macOS. Unter Linux den Sidecar im App-Container nutzen: npm run docker:up:nlp"
}

port_in_use() {
  lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1
}

wait_for_port() {
  local port="$1"
  local seconds="${2:-30}"
  local i
  i=0
  while [[ "$i" -lt "$seconds" ]]; do
    if port_in_use "$port"; then
      return 0
    fi
    sleep 1
    i=$((i + 1))
  done
  return 1
}

docker_available() {
  command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1
}

should_remove_docker_image() {
  local ref="$1"
  case "$ref" in
    arsnovaeu-spacy:* | arsnova-spacy:* | arsnova-eu:* | arsnovaeu-app:* | \
    arsnovaeu-spacy | arsnova-spacy | arsnova-eu | \
    */arsnova.eu:* | */arsnova.eu)
      return 0
      ;;
    *)
      return 1
      ;;
  esac
}

clean_docker_images() {
  if ! docker_available; then
    info "Docker nicht erreichbar — Image-Bereinigung übersprungen."
    return 0
  fi

  info "Stoppe optionalen Docker-spaCy-Sidecar (Host-Socket ersetzt ihn) …"
  docker rm -f arsnova-v3-spacy >/dev/null 2>&1 || true

  info "Entferne lokale arsnova-/spaCy-Images …"
  local ref
  while IFS= read -r ref; do
    [[ -n "$ref" ]] || continue
    [[ "$ref" == "<none>:<none>" ]] && continue
    if should_remove_docker_image "$ref"; then
      docker rmi -f "$ref" >/dev/null 2>&1 || true
      info "  entfernt $ref"
    fi
  done <<EOF
$(docker images --format '{{.Repository}}:{{.Tag}}' 2>/dev/null || true)
EOF

  info "Entferne baumelnde Docker-Images …"
  docker image prune -f >/dev/null
}

clean_workspace() {
  info "Gebe Dev-Ports 3000/3001/3002/4200 frei …"
  node "$ROOT/scripts/free-dev-ports.mjs"
  info "Lösche generierte Artefakte (dist, .angular, coverage) …"
  npm run clean:generated
  clean_docker_images
}

ensure_postgres_redis() {
  if port_in_use 5432 && port_in_use 6379; then
    info "Postgres (5432) und Redis (6379) laufen bereits."
  else
    docker_available || fail "Postgres/Redis sind nicht erreichbar und Docker fehlt. Bitte npm run docker:up:dev."
    info "Starte Postgres und Redis …"
    npm run docker:up:dev
  fi
  wait_for_postgres
}

postgres_accepts_connections() {
  if docker exec arsnova-v3-postgres pg_isready -U arsnova_user -d arsnova_v3_dev >/dev/null 2>&1; then
    return 0
  fi
  if command -v pg_isready >/dev/null 2>&1 \
    && pg_isready -h 127.0.0.1 -p 5432 -d arsnova_v3_dev >/dev/null 2>&1; then
    return 0
  fi
  return 1
}

wait_for_postgres() {
  local i=0
  while [[ "$i" -lt 30 ]]; do
    if postgres_accepts_connections; then
      return 0
    fi
    sleep 1
    i=$((i + 1))
  done
  fail "Postgres auf Port 5432 ist nicht bereit (pg_isready)."
}

ensure_schema() {
  [[ -f "$ROOT/.env" ]] || fail "Lokale .env fehlt. Bitte .env.example nach .env kopieren."
  info "Synchronisiere Datenbankschema (prisma:migrate) …"
  npm run prisma:migrate
  npm run prisma:generate
}

sidecar_healthy() {
  [[ -S "$SOCKET" ]] || return 1
  NLP_SOCKET_PATH="$SOCKET" "$1" "$ROOT/docker/spacy/healthcheck.py" >/dev/null 2>&1
}

sidecar_italian_status() {
  local response status
  response="$(curl --silent --noproxy '*' --max-time 3 --unix-socket "$SOCKET" \
    --header 'Content-Type: application/json' \
    --data '{"locale":"it","texts":[{"id":"probe","text":"Leggo molti libri."}]}' \
    --write-out '%{http_code}' http://localhost/normalize)" || return 1
  status="${response: -3}"
  if [[ "$status" == 200 && "$response" != *'"modelId":"it_arsnova_pos@1.0.0"'* ]]; then
    status=400
  fi
  printf '%s' "$status"
}

python_has_models() {
  "$1" -c 'import spacy; spacy.load("de_core_news_sm"); spacy.load("en_core_web_sm"); spacy.load("fr_core_news_sm"); spacy.load("es_core_news_sm")' \
    >/dev/null 2>&1
}

resolve_python() {
  local candidate
  if [[ -n "$VENV_DIR" ]]; then
    candidate="$VENV_DIR/bin/python"
    [[ -x "$candidate" ]] || fail "NLP_VENV hat kein python: $candidate"
    python_has_models "$candidate" || fail "NLP_VENV fehlen spaCy-Sprachdaten für de/en/fr/es/it. Installiere die Pakete aus docker/spacy/requirements.txt und docker/spacy/requirements-models.txt in diesem venv."
    PYTHON_BIN="$candidate"
    return 0
  fi

  for candidate in \
    "$ROOT/docker/spacy/.venv/bin/python" \
    /tmp/arsnova-spacy-venv/bin/python; do
    if [[ -x "$candidate" ]] && python_has_models "$candidate"; then
      PYTHON_BIN="$candidate"
      return 0
    fi
  done

  return 1
}

# spaCy 3.8.15 (docker/spacy/requirements.txt) hat keine Pakete für Python 3.14+.
python_in_supported_range() {
  "$1" -c 'import sys; raise SystemExit(0 if (3, 10) <= sys.version_info[:2] < (3, 14) else 1)' \
    >/dev/null 2>&1
}

ensure_python() {
  local venv_dir py candidate base_python=""
  if resolve_python; then
    return 0
  fi

  venv_dir="$ROOT/docker/spacy/.venv"
  py="$venv_dir/bin/python"
  if [[ -x "$py" ]] && python_in_supported_range "$py"; then
    info "Ergänze die Sprachdaten im vorhandenen spaCy-venv …"
  else
    # Der erste passende Interpreter kann ohne venv-Modul installiert sein
    # (Debian/Ubuntu: pythonX.Y-venv separat), daher den nächsten versuchen.
    for candidate in python3.13 python3.12 python3.11 python3.10 python3; do
      command -v "$candidate" >/dev/null 2>&1 || continue
      python_in_supported_range "$candidate" || continue
      info "Lege spaCy-venv mit $candidate an unter $venv_dir (erster Lauf lädt de/en/fr/es/it, oft mehrere Minuten) …"
      if "$candidate" -m venv --clear "$venv_dir"; then
        base_python="$candidate"
        break
      fi
      info "venv mit $candidate fehlgeschlagen (fehlt das venv-Paket, z. B. ${candidate}-venv?); versuche den nächsten Interpreter …"
    done
    [[ -n "$base_python" ]] || fail \
      "Python 3.10–3.13 mit venv-Modul erforderlich (spaCy 3.8.15 hat keine Pakete für Python 3.14+; gefunden: $(python3 --version 2>/dev/null || echo 'kein python3')). Bitte z. B. python3.13 installieren (brew install python@3.13; Debian/Ubuntu zusätzlich python3.13-venv)."
  fi
  "$py" -m pip install --upgrade pip >/dev/null
  "$py" -m pip install -r "$ROOT/docker/spacy/requirements.txt"
  "$py" -m pip install --no-deps --require-hashes -r "$ROOT/docker/spacy/requirements-models.txt"
  "$py" -m pip check
  python_has_models "$py" || fail "spaCy-Modelle de/en/fr/es/it konnten nicht geladen werden."
  PYTHON_BIN="$py"
}

start_sidecar() {
  local python_bin="$1" old_pid="" old_command="" italian_status=""
  if sidecar_healthy "$python_bin"; then
    local probe_attempt
    for probe_attempt in 1 2 3; do
      italian_status="$(sidecar_italian_status)" || italian_status=""
      if [[ "$italian_status" != 503 || "$probe_attempt" -eq 3 ]]; then
        break
      fi
      sleep 1
    done
    case "$italian_status" in
      200) info "Sidecar läuft bereits mit italienischer Wortarterkennung ($SOCKET)."; return 0 ;;
      400) info "Laufender Sidecar verwendet noch kein italienisches Wortartmodell ($SOCKET)." ;;
      503) fail "Sidecar auf $SOCKET ist weiterhin ausgelastet. Bitte erneut versuchen." ;;
      *) fail "Italienisches Wortartmodell auf $SOCKET konnte nicht geprüft werden. Bitte erneut versuchen." ;;
    esac
  fi

  if [[ -f "$SIDECAR_PID_FILE" ]]; then
    old_pid="$(cat "$SIDECAR_PID_FILE" 2>/dev/null || true)"
    if [[ "$old_pid" =~ ^[1-9][0-9]*$ ]]; then
      old_command="$(ps -p "$old_pid" -o command= 2>/dev/null || true)"
    fi
  fi

  if [[ "$old_command" == *"$ROOT/docker/spacy/server.py" ]]; then
    info "Starte den verwalteten Sidecar neu ($old_pid)."
    kill "$old_pid" 2>/dev/null || true
    local attempts=0
    while kill -0 "$old_pid" 2>/dev/null; do
      [[ "$attempts" -lt 10 ]] || fail "Sidecar $old_pid konnte nicht gestoppt werden."
      sleep 1
      attempts=$((attempts + 1))
    done
  elif [[ "$italian_status" == 400 ]]; then
    fail "Bitte den separat gestarteten Sidecar auf $SOCKET beenden und das Skript erneut starten."
  fi

  if [[ -S "$SOCKET" ]]; then
    info "Entferne verwaisten Socket $SOCKET"
    rm -f "$SOCKET"
  fi
  rm -f "$SIDECAR_PID_FILE"

  info "Starte Host-Sidecar auf $SOCKET …"
  : >"$SIDECAR_LOG"
  nohup env NLP_SOCKET_PATH="$SOCKET" "$python_bin" "$ROOT/docker/spacy/server.py" \
    >>"$SIDECAR_LOG" 2>&1 &
  echo $! >"$SIDECAR_PID_FILE"

  local i
  i=0
  while [[ "$i" -lt 90 ]]; do
    if sidecar_healthy "$python_bin" && [[ "$(sidecar_italian_status)" == 200 ]]; then
      info "Sidecar ist bereit und unterstützt italienische Wortarterkennung."
      return 0
    fi
    sleep 1
    i=$((i + 1))
  done
  fail "Sidecar wurde nicht gesund. Log: $SIDECAR_LOG"
}

upsert_env_var() {
  local file="$1"
  local key="$2"
  local value="$3"
  local tmp
  tmp="$(mktemp)"
  if [[ -f "$file" ]]; then
    awk -v k="$key" -v v="$value" '
      BEGIN { done = 0 }
      $0 ~ ("^" k "=") { print k "=" v; done = 1; next }
      { print }
      END { if (!done) print k "=" v }
    ' "$file" >"$tmp"
  else
    printf '%s=%s\n' "$key" "$value" >"$tmp"
  fi
  mv "$tmp" "$file"
}

ensure_env() {
  local env_file="$ROOT/.env"
  [[ -f "$env_file" ]] || fail "Lokale .env fehlt. Bitte .env.example nach .env kopieren."
  upsert_env_var "$env_file" "NLP_ENABLED" "true"
  upsert_env_var "$env_file" "NLP_SOCKET_PATH" "$SOCKET"
  upsert_env_var "$env_file" "NLP_TIMEOUT_MS" "$TIMEOUT_MS"
  info "Lokale .env: NLP_ENABLED=true, NLP_SOCKET_PATH=$SOCKET, NLP_TIMEOUT_MS=$TIMEOUT_MS"
}

load_nvm_if_present() {
  # Homebrew-npm und `npm run …` setzen npm_config_prefix (z. B. /opt/homebrew).
  # nvm lehnt das ab; vor dem Laden zurücksetzen.
  unset npm_config_prefix NPM_CONFIG_PREFIX
  if [[ -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ]]; then
    # shellcheck disable=SC1090
    . "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
    if [[ -f "$ROOT/.nvmrc" ]]; then
      nvm use
    fi
  fi
  command -v node >/dev/null 2>&1 || fail "node fehlt. Bitte Node aus .nvmrc nutzen."
  command -v npm >/dev/null 2>&1 || fail "npm fehlt."
}

localized_dist_paths() {
  printf '%s\n' \
    "$ROOT/apps/frontend/dist/browser/de/index.html" \
    "$ROOT/apps/frontend/dist/browser/en/index.html" \
    "$ROOT/apps/frontend/dist/browser/fr/index.html" \
    "$ROOT/apps/frontend/dist/browser/es/index.html" \
    "$ROOT/apps/frontend/dist/browser/it/index.html" \
    "$ROOT/apps/backend/dist/index.js"
}

require_localized_dist() {
  local path
  local missing=()
  while IFS= read -r path; do
    if [[ ! -f "$path" ]]; then
      missing+=("${path#"$ROOT/"}")
    fi
  done < <(localized_dist_paths)
  if ((${#missing[@]} == 0)); then
    return 0
  fi
  printf 'Fehlende Build-Artefakte:\n' >&2
  printf '  %s\n' "${missing[@]}" >&2
  return 1
}

build_prod() {
  info "Baue Produktions-Frontend aller Locales (de/en/fr/es/it) plus Backend …"
  npm run build:prod
  require_localized_dist || fail "build:prod hat nicht alle Locale-Ausgaben erzeugt."
}

ensure_prod_hmac_secret() {
  if [[ -n "${YJS_SHARE_TOKEN_SECRET:-}" ]]; then
    export YJS_SHARE_TOKEN_SECRET
    return 0
  fi
  # Die lokale .env-Vorlage hat ein kurzes JWT_SECRET. start:prod (NODE_ENV=production)
  # verlangt mindestens 32 UTF-8-Bytes. Nur Prozessumgebung, nicht .env.
  YJS_SHARE_TOKEN_SECRET="$(
    node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64'))"
  )"
  export YJS_SHARE_TOKEN_SECRET
  info "Lokales YJS_SHARE_TOKEN_SECRET fuer start:prod gesetzt (JWT_SECRET in .env ist kuerzer als 32 Bytes)."
}

dump_backend_log() {
  if [[ -f "$BACKEND_LOG" ]]; then
    printf 'Letzte Zeilen aus %s:\n' "$BACKEND_LOG" >&2
    tail -n 30 "$BACKEND_LOG" >&2 || true
  fi
}

dump_frontend_log() {
  if [[ -f "$FRONTEND_LOG" ]]; then
    printf 'Letzte Zeilen aus %s:\n' "$FRONTEND_LOG" >&2
    tail -n 30 "$FRONTEND_LOG" >&2 || true
  fi
}

start_prod_backend() {
  info "Starte Produktions-Backend mit $(node -v) (liefert /de /en /fr /es /it aus dist) …"
  ensure_prod_hmac_secret
  node "$ROOT/scripts/free-dev-ports.mjs" --ports=3000,3001,3002 >/dev/null
  : >"$BACKEND_LOG"
  (
    cd "$ROOT" || exit 1
    export NLP_ENABLED=true
    export NLP_SOCKET_PATH="$SOCKET"
    export NLP_TIMEOUT_MS="$TIMEOUT_MS"
    export YJS_SHARE_TOKEN_SECRET
    exec node "$ROOT/scripts/start-backend-prod.mjs"
  ) >>"$BACKEND_LOG" 2>&1 &
  local bg_pid=$!
  local i
  i=0
  while [[ "$i" -lt 40 ]]; do
    if port_in_use 3000; then
      break
    fi
    if ! kill -0 "$bg_pid" 2>/dev/null; then
      dump_backend_log
      fail "Produktions-Backend ist beendet, Port 3000 bleibt leer. Log: $BACKEND_LOG"
    fi
    sleep 1
    i=$((i + 1))
  done
  if ! port_in_use 3000; then
    dump_backend_log
    fail "Backend lauscht nicht auf Port 3000. Log: $BACKEND_LOG"
  fi
  i=0
  while [[ "$i" -lt 40 ]]; do
    if curl -sf "http://127.0.0.1:3000/trpc/health.check" >/dev/null 2>&1; then
      info "Backend ist erreichbar (health.check)."
      return 0
    fi
    if ! kill -0 "$bg_pid" 2>/dev/null; then
      dump_backend_log
      fail "Produktions-Backend ist beendet. Log: $BACKEND_LOG"
    fi
    sleep 1
    i=$((i + 1))
  done
  dump_backend_log
  fail "Backend-Healthcheck fehlgeschlagen. Log: $BACKEND_LOG"
}

start_localize_frontend() {
  info "Starte lokalisierten Dist auf Port 4200 (serve:localize:api, kein ng serve) …"
  require_localized_dist || fail \
    "Kein vollständiger Locale-Build (de/en/fr/es/it unter apps/frontend/dist/browser)."
  node "$ROOT/scripts/free-dev-ports.mjs" --ports=4200 >/dev/null
  : >"$FRONTEND_LOG"
  (
    cd "$ROOT" || exit 1
    exec node "$ROOT/apps/frontend/scripts/serve-localized-with-api.mjs"
  ) >>"$FRONTEND_LOG" 2>&1 &
  local bg_pid=$!
  local i
  i=0
  while [[ "$i" -lt 20 ]]; do
    if port_in_use 4200; then
      info "Frontend ist erreichbar: http://localhost:4200/de/"
      return 0
    fi
    if ! kill -0 "$bg_pid" 2>/dev/null; then
      dump_frontend_log
      fail "Locale-Server ist beendet, Port 4200 bleibt leer. Log: $FRONTEND_LOG"
    fi
    sleep 1
    i=$((i + 1))
  done
  dump_frontend_log
  fail "Locale-Server lauscht nicht auf Port 4200. Log: $FRONTEND_LOG"
}

prompt_code_if_needed() {
  local raw attempt
  if [[ -n "$CODE" ]]; then
    is_session_code "$CODE" || fail "Ungültiger Session-Code ${CODE}. Erwartet: genau 6 Zeichen (A-Z, 0-9)."
    return 0
  fi
  if [[ -n "${SESSION_CODE:-}" ]]; then
    CODE="$(normalize_code "$SESSION_CODE")"
    is_session_code "$CODE" || fail "Ungültiger Session-Code in SESSION_CODE. Erwartet: genau 6 Zeichen (A-Z, 0-9)."
    return 0
  fi
  [[ -t 0 ]] || fail "Bitte einen 6-stelligen Session-Code angeben (--code ABC123 oder SESSION_CODE=ABC123)."
  cat <<'EOF'

Jetzt im Browser eine Host-Session mit dem Demo-Quiz starten
(Freitextfrage anzeigen). Host-Tab offen lassen, dann den
Session-Code hier eingeben — nicht auf der Startseite joinen.

EOF
  attempt=0
  while [[ "$attempt" -lt 5 ]]; do
    printf 'Session-Code (6 Zeichen): '
    read -r raw
    CODE="$(normalize_code "$raw")"
    if is_session_code "$CODE"; then
      return 0
    fi
    printf 'Ungültig. Bitte genau 6 Zeichen (A-Z, 0-9) eingeben.\n'
    attempt=$((attempt + 1))
  done
  fail "Kein gültiger Session-Code eingegeben."
}

confirm_demo_quiz() {
  cat <<'EOF'

============================================================
  Clean + Produktions-Build aller Locales + spaCy-Seeds
============================================================
  1. Alte Dist-/Cache-Artefakte und lokale arsnova-Images werden
     gelöscht. Postgres/Redis-Daten bleiben.
  2. npm run build:prod erzeugt de/en/fr/es/it.
  3. Danach Host-Session mit dem Demo-Quiz starten.
     Quizkanal: Freitextfrage (DE: „Was hilft dir beim Lernen?“).
     Host-Tab (/session/CODE/host) offen lassen. Code nur ins Terminal,
     nicht ins Join-Feld auf der Startseite (das ist der Voter-Zugang).
  4. Q&A-Kanal darf an sein (das Seed schaltet ihn sonst mit an).
  5. Danach schreibt seed:moderation-compass Q&A-Overlay, Quiz-Ergebnisse
     und Tempo-Blitzlicht für den Moderationskompass (Button Moderation).

  Ohne diese Freitextfrage kann die Wortwolke nicht befüllt werden.
============================================================

EOF
  if [[ "$YES" -eq 1 ]]; then
    return 0
  fi
  [[ -t 0 ]] || fail "Nicht-interaktiv: bitte --yes und --code ABC123 übergeben."
  printf 'Weiter mit Enter, Abbruch mit Ctrl+C … '
  read -r _
}

run_seeds() {
  # Q&A-Flags literal übergeben; lokale Flag-Variable ist unter set -u unzuverlässig.
  info "Befülle Quizkanal (Freitextfrage) — seed:session-votes …"
  if [[ "$DRY_RUN" -eq 1 ]]; then
    npm run seed:session-votes -w @arsnova/backend -- --code "$CODE" --dry-run
  else
    npm run seed:session-votes -w @arsnova/backend -- --code "$CODE"
  fi

  if [[ "$APPEND_QA" -eq 1 ]]; then
    info "Befülle Q&A-Kanal — seed:qa-forum --append …"
    if [[ "$DRY_RUN" -eq 1 ]]; then
      npm run seed:qa-forum -w @arsnova/backend -- --code "$CODE" --append --dry-run
    else
      npm run seed:qa-forum -w @arsnova/backend -- --code "$CODE" --append
    fi
  else
    info "Befülle Q&A-Kanal — seed:qa-forum --replace …"
    if [[ "$DRY_RUN" -eq 1 ]]; then
      npm run seed:qa-forum -w @arsnova/backend -- --code "$CODE" --replace --dry-run
    else
      npm run seed:qa-forum -w @arsnova/backend -- --code "$CODE" --replace
    fi
  fi

  info "Befülle Moderationskompass (8.9a) — seed:moderation-compass …"
  if [[ "$DRY_RUN" -eq 1 ]]; then
    npm run seed:moderation-compass -w @arsnova/backend -- --code "$CODE" --dry-run
  else
    npm run seed:moderation-compass -w @arsnova/backend -- --code "$CODE"
  fi
}

if [[ "${BASH_SOURCE[0]}" != "$0" ]]; then
  return 0
fi

parse_args "$@"

if [[ "$HELP" -eq 1 ]]; then
  print_usage
  exit 0
fi

if [[ -n "$CODE" ]]; then
  is_session_code "$CODE" || fail "Ungültiger Session-Code ${CODE}. Erwartet: genau 6 Zeichen (A-Z, 0-9)."
fi

require_macos
cd "$ROOT"
confirm_demo_quiz
load_nvm_if_present

if [[ "$SKIP_CLEAN" -eq 1 ]]; then
  info "Aufräumen übersprungen (--skip-clean)."
else
  clean_workspace
fi

ensure_postgres_redis
ensure_schema
ensure_python
info "Python: $PYTHON_BIN"
"$PYTHON_BIN" "$ROOT/docker/spacy/train_italian.py"
start_sidecar "$PYTHON_BIN"
ensure_env

if [[ "$SKIP_BUILD" -eq 1 ]]; then
  info "build:prod übersprungen (--skip-build)."
  require_localized_dist || fail \
    "Kein vollständiger Locale-Build (de/en/fr/es/it). --skip-build weglassen oder zuerst npm run build:prod. ng serve auf 4200 reicht nicht."
else
  build_prod
fi

if [[ "$KEEP_BACKEND" -eq 1 ]]; then
  info "Backend bleibt unverändert (--keep-backend)."
  port_in_use 3000 || fail "Kein Backend auf Port 3000. --keep-backend weglassen oder start:prod selbst starten."
else
  start_prod_backend
fi

start_localize_frontend

prompt_code_if_needed
info "Session $CODE"
run_seeds

cat <<EOF

Fertig. Host-Ansicht in demselben Tab hart neu laden
(nicht den Session-Code auf der Startseite eingeben — das ist der Voter-Join):

  http://localhost:4200/de/session/${CODE}/host
  http://localhost:4200/en/session/${CODE}/host
  http://localhost:4200/fr/session/${CODE}/host
  http://localhost:4200/es/session/${CODE}/host
  http://localhost:4200/it/session/${CODE}/host

  Derselbe Host-Pfad unter http://localhost:3000/{de,en,fr,es,it}/session/${CODE}/host

  Quizkanal -> Freitextfrage -> Wortwolke -> Sprachformen glätten
  Q&A -> Wortwolke -> Einzelwörter / Sprachformen glätten
  Button Moderation (Kompass). Tempo-Presence gilt ca. 3 Minuten.
  Weitere Quiz-Fakten: jeweilige Frage im Quizkanal als Ergebnis anzeigen.

Sidecar-Log: $SIDECAR_LOG
Backend-Log: $BACKEND_LOG
Frontend-Log: $FRONTEND_LOG
EOF
