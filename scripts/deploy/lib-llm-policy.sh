#!/usr/bin/env bash
# shellcheck shell=bash

set_production_toggle() {
  local env_file="${1:?production env file required}" key="$2" value="$3"
  local tmp
  [[ "$key" =~ ^[A-Z_]+$ && ( "$value" == true || "$value" == false ) ]] || return 1
  if [[ ! -f "$env_file" ]]; then
    echo "Fehler: $env_file für $key nicht gefunden." >&2
    return 1
  fi

  # Compose liest diese Datei auch nach einem Checkout auf den Vorgänger.
  # Realpath erhält gegebenenfalls den Symlink auf die Betreiberkonfiguration.
  env_file="$(realpath "$env_file")" || return 1
  tmp="$(mktemp "$env_file.toggle.XXXXXX")" || return 1
  if ! awk -v key="$key" -v value="$value" '
    $0 ~ ("^[[:space:]]*(export[[:space:]]+)?" key "[[:space:]]*=") {
      if (!written++) print key "=" value
      next
    }
    { print }
    END { if (!written) print key "=" value }
  ' "$env_file" >"$tmp"; then
    rm -f -- "$tmp"
    return 1
  fi
  if cmp -s "$env_file" "$tmp"; then
    rm -f -- "$tmp"
  elif ! mv -f -- "$tmp" "$env_file"; then
    rm -f -- "$tmp"
    return 1
  fi
}

disable_private_llm() {
  set_production_toggle "$1" OPEN_WEIGHT_LLM_ENABLED false || return 1
  echo 'Privater LLM-Zugriff für diesen App-Host deaktiviert.'
}
