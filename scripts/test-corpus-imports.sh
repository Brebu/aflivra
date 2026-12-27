#!/usr/bin/env bash
set -euo pipefail
wrapper="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/run-corpus-imports.sh"
sandbox=$(mktemp -d)
trap 'rm -rf "$sandbox"' EXIT
cd "$sandbox"
git init -q
git config user.name test
git config user.email test@example.invalid
mkdir -p scripts public/{data,situr,amccrs,eida,lmi}
printf baseline > public/data/snapshot-transport.json
for source in situr amccrs eida lmi; do
  printf old > "public/$source/snapshot.gz"
  cat > "scripts/import-$source-snapshot.mjs" <<EOF
import fs from 'node:fs';
fs.writeFileSync('public/$source/snapshot.gz','new');
fs.appendFileSync('public/data/snapshot-transport.json',':$source');
if ('$source'==='amccrs') {
 fs.writeFileSync('public/amccrs/partial.gz','partial');
 process.exit(1);
}
EOF
done
cat > scripts/verify-corpus-refresh.mjs <<'EOF'
if (process.argv[process.argv.indexOf('--source')+1]==='lmi') process.exit(1);
EOF
git add .
git commit -qm baseline
export GITHUB_OUTPUT="$sandbox/outputs" GITHUB_STEP_SUMMARY="$sandbox/summary"
bash "$wrapper" all
test "$(cat public/amccrs/snapshot.gz)" = old
test ! -e public/amccrs/partial.gz
for source in situr eida; do test "$(cat "public/$source/snapshot.gz")" = new; done
test "$(cat public/lmi/snapshot.gz)" = old
test "$(cat public/data/snapshot-transport.json)" = baseline:situr:eida
grep -qx 'failed_sources=amccrs,lmi' "$GITHUB_OUTPUT"
grep -q 'amccrs' "$GITHUB_STEP_SUMMARY"
printf 'Partial failure isolation passed\n'
