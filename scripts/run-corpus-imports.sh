#!/usr/bin/env bash
# Run only from a clean CI checkout. If an importer fails after writing files,
# revert only its corpus and the transport registry to their pre-import state.
# Successful siblings are retained; any rollback error is fatal.
set -euo pipefail
source_selection="${1:-all}"
case "$source_selection" in all|situr|amccrs|eida|lmi) ;; *) echo "Invalid corpus source" >&2; exit 2 ;; esac
registry=public/data/snapshot-transport.json
backup=$(mktemp)
trap 'rm -f "$backup"' EXIT
failed=()
for source in situr amccrs eida lmi; do
  [[ "$source_selection" == all || "$source_selection" == "$source" ]] || continue
  cp "$registry" "$backup"
  echo "::group::Import ${source}"
  if node "scripts/import-${source}-snapshot.mjs" && node scripts/verify-corpus-refresh.mjs --base-ref HEAD --source "$source"; then
    echo "::endgroup::"
  else
    echo "::endgroup::"
    echo "::warning::Import ${source} a eșuat; snapshotul anterior rămâne neschimbat."
    git restore --source=HEAD --worktree -- "public/${source}"
    git clean -fd -- "public/${source}"
    cp "$backup" "$registry"
    failed+=("$source")
  fi
done
failed_sources=$(IFS=,; echo "${failed[*]}")
printf 'failed_sources=%s\n' "$failed_sources" >> "$GITHUB_OUTPUT"
if [[ -n "$failed_sources" ]]; then
  printf '⚠️ Surse eșuate (snapshoturile anterioare păstrate): %s\n' "$failed_sources" >> "$GITHUB_STEP_SUMMARY"
fi
