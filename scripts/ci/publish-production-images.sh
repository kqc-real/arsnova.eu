#!/usr/bin/env bash
# Veröffentlicht geprüfte Images für beide Architekturen aus den Build-Artefakten.
set -euo pipefail

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
: "${IMAGE_NAME:?registry repository required}" "${GITHUB_SHA:?commit sha required}"
: "${ARTIFACT_DIR:?artifact directory required}" "${GITHUB_OUTPUT:?output path required}"

push_image() {
  local local_tag="$1" registry_tag="$2" output_name="$3" push_log="$4"
  local image_ref

  docker tag "$local_tag" "$registry_tag"
  docker push "$registry_tag" | tee "$push_log"
  image_ref="$(bash "$script_dir/resolve-pushed-image-ref.sh" "$IMAGE_NAME" "$registry_tag" "$push_log")"
  printf '%s=%s\n' "$output_name" "$image_ref" >> "$GITHUB_OUTPUT"
  echo "Registry-Referenz ($registry_tag): $image_ref"
}

for arch in arm64 amd64; do
  platform_dir="$ARTIFACT_DIR/production-image-$GITHUB_SHA-$arch"
  # Vor dem Push Commit, Archiv, Image-ID und Plattform erneut prüfen.
  bash "$script_dir/load-production-image.sh" "$platform_dir" "$GITHUB_SHA" "linux/$arch"
  bash "$script_dir/load-production-image.sh" "$platform_dir/spacy" "$GITHUB_SHA" "linux/$arch"
  bash "$script_dir/load-production-image.sh" "$platform_dir/encoder" "$GITHUB_SHA" "linux/$arch"

  commit_tag="$GITHUB_SHA"
  if [[ "$arch" == amd64 ]]; then
    commit_tag="$commit_tag-amd64"
  fi
  push_image arsnova-eu:production "$IMAGE_NAME:$commit_tag" "image_ref_$arch" "$platform_dir/app-push.log"
  push_image arsnova-spacy:3.8.15-pos1 "$IMAGE_NAME:spacy-3.8.15-pos1-$commit_tag" \
    "spacy_image_ref_$arch" "$platform_dir/spacy-push.log"
  push_image arsnova-wordcloud-encoder:e5-small "$IMAGE_NAME:e5-small-$commit_tag" \
    "encoder_image_ref_$arch" "$platform_dir/encoder-push.log"
done
