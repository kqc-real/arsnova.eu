#!/usr/bin/env bash
# shellcheck shell=bash

disable_private_llm() {
  local env_file="${1:?production env file required}"
  local tmp
  if [[ ! -f "$env_file" ]]; then
    echo "Fehler: $env_file für die LLM-Abschaltung nicht gefunden." >&2
    return 1
  fi

  # Compose liest diese Datei auch nach einem Checkout auf den Vorgänger.
  # Realpath erhält gegebenenfalls den Symlink auf die Betreiberkonfiguration.
  env_file="$(realpath "$env_file")" || return 1
  tmp="$(mktemp "$env_file.llm.XXXXXX")" || return 1
  if ! awk '
    /^[[:space:]]*(export[[:space:]]+)?OPEN_WEIGHT_LLM_ENABLED[[:space:]]*=/ {
      if (!written++) print "OPEN_WEIGHT_LLM_ENABLED=false"
      next
    }
    { print }
    END { if (!written) print "OPEN_WEIGHT_LLM_ENABLED=false" }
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
  echo 'Privater LLM-Zugriff für diesen App-Host deaktiviert.'
}
