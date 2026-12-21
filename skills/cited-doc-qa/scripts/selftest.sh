#!/usr/bin/env bash
# Self-test for the cited-doc-qa skill: indexes the bundled sample documents into a
# temporary folder, runs a search, and checks that `verify` passes a good answer
# and rejects a bad one. Touches nothing outside that temporary folder.
set -euo pipefail

SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DOCQA="$SKILL_DIR/scripts/docqa.py"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
export DOCQA_INDEX="$WORK/index.json"

python3 "$DOCQA" ingest "$SKILL_DIR/assets/sample"
python3 "$DOCQA" search "late payment interest" -k 1 | tee "$WORK/search.txt"
CID="$(grep -o '^=== \[C[0-9]*\]' "$WORK/search.txt" | head -1 | grep -o 'C[0-9]*')"

printf 'Overdue amounts carry interest of "1.5%% per month" [%s].\n' "$CID" > "$WORK/good.md"
printf 'Overdue amounts carry interest of "3%% per month" [%s]. The vendor is based in Singapore and was founded in 2009.\n' "$CID" > "$WORK/bad.md"

python3 "$DOCQA" verify "$WORK/good.md"
if python3 "$DOCQA" verify "$WORK/bad.md"; then
  echo "SELFTEST FAILED: verify accepted a wrong quote and an uncited claim" >&2
  exit 1
fi
echo
echo "SELFTEST PASSED"
