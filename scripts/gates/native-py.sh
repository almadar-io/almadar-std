#!/usr/bin/env bash
# Native test gate: run every __tests__/*.native.py with python3 -I against the staged orb (ORB). A script that exits non-zero fails the gate, and so does a run that finds none.
set -u
cd "${NATIVE_ROOT:-$(dirname "$0")/../..}"
: "${ORB:?ORB must name the staged orb binary}"
export ORB_BIN="$ORB"
out=$(mktemp -d)
files=$(find __tests__ -name '*.native.py' | LC_ALL=C sort)
if [ -z "$files" ]; then
  echo "native-py: no __tests__/*.native.py found"
  exit 2
fi
failed=0
for f in $files; do
  case "$f" in
    *infra-projection*) run=(python3 -I "$f" --orb "$ORB" --out "$out/infra") ;;
    *) run=(python3 -I "$f") ;;
  esac
  if "${run[@]}"; then
    echo "native-py: $f ok"
  else
    echo "native-py: $f FAILED"
    failed=$((failed + 1))
  fi
done
rm -rf "$out"
echo "native-py: $(printf '%s\n' "$files" | grep -c .) scripts, $failed failed"
[ "$failed" -eq 0 ]
