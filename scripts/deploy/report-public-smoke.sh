#!/usr/bin/env bash
# Meldet das Smoke-Ergebnis des Release-Runners für genau diesen CI-Versuch.
set -euo pipefail

deploy_dir="${DEPLOY_DIR:?DEPLOY_DIR fehlt}"
expected="${DEPLOY_RUN_KEY:?DEPLOY_RUN_KEY fehlt} ${DEPLOY_SHA:?DEPLOY_SHA fehlt}"
if ! result="$(cat -- "${deploy_dir%/}/.deploy-state/public-smoke.state" 2>/dev/null)"; then
  echo 'Kein öffentliches Smoke-Ergebnis vorhanden. Details stehen im Schritt »Deploy via SSH«.' >&2
  exit 1
fi

case "$result" in
  "$expected success")
    echo 'Öffentlicher HTTPS-Smoke-Test für diesen Release bestanden.'
    ;;
  "$expected failure")
    echo 'Öffentlicher HTTPS-Smoke-Test fehlgeschlagen. Den Rollback-Status zeigt »Deploy via SSH«.' >&2
    exit 1
    ;;
  *)
    echo 'Kein gültiges öffentliches Smoke-Ergebnis für diesen CI-Versuch. Details stehen im Schritt »Deploy via SSH«.' >&2
    exit 1
    ;;
esac
