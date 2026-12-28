#!/usr/bin/env bash
# Liefert die Deploy-Matrix und die LLM-Abschaltung für den aktuellen Main-Release.
set -euo pipefail

validate_targets() {
  local name="$1" targets="$2"
  case "$targets" in
    '' | arm64 | amd64 | arm64,amd64 | amd64,arm64) ;;
    *)
      echo "$name muss arm64, amd64 oder arm64,amd64 sein." >&2
      return 1
      ;;
  esac
}

deploy_targets="${DEPLOY_TARGETS:-arm64}"
llm_disabled_targets="${DEPLOY_LLM_DISABLED_TARGETS:-}"
validate_targets DEPLOY_TARGETS "$deploy_targets"
validate_targets DEPLOY_LLM_DISABLED_TARGETS "$llm_disabled_targets"

target() {
  local arch="$1" environment="$2" secret_suffix="$3" smoke_host="$4" disable_private_llm=false
  if [[ ",$llm_disabled_targets," == *",$arch,"* ]]; then
    disable_private_llm=true
  fi
  printf '{"arch":"%s","environment":"%s","secret_suffix":"%s","smoke_host":"%s","disable_private_llm":%s}' \
    "$arch" "$environment" "$secret_suffix" "$smoke_host" "$disable_private_llm"
}

arm64="$(target arm64 production '' arsnova.eu)"
amd64="$(target amd64 production-amd64 _AMD64 arsnova.click)"
case "$deploy_targets" in
  arm64) targets="[$arm64]" ;;
  amd64) targets="[$amd64]" ;;
  *) targets="[$arm64,$amd64]" ;;
esac
printf 'targets=%s\n' "$targets"
