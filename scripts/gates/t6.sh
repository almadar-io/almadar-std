#!/usr/bin/env bash
# T6 gate: the std lint suite run over every std organism (`orb lint all`), ratcheted against scripts/gates/known-failures/lint.txt.
# The lint rules' own goldens run in t4 (spec/cli/lint-*.replay.goldens.json) and their finding codes in t5.
set -u
. "$(dirname "$0")/ratchet.sh"
cd "${T4_ROOT:-$(dirname "$0")/../..}"
ORB=${ORB:-orb}
G=${GATES_DIR:-scripts/gates}
mkdir -p $G/.observed $G/known-failures
touch $G/known-failures/lint.txt
obs=$G/.observed/lint.txt
: > "$obs"
files=$(find behaviors/lolo -path '*/organisms/*.lolo' | LC_ALL=C sort)
count=$(printf '%s\n' "$files" | grep -c . || true)
if [ "$count" -eq 0 ]; then
  echo "t6 lint: no organism files found under behaviors/lolo"
  exit 2
fi
parts=$(mktemp -d)
lint_one() {
  $ORB lint all "$1" --json 2>/dev/null | node -e '
    const name = process.argv[1];
    let text = "";
    process.stdin.on("data", (c) => { text += c; });
    process.stdin.on("end", () => {
      let report;
      try { report = JSON.parse(text); } catch { console.log(`${name}#UNREADABLE`); return; }
      for (const finding of report.findings ?? []) console.log(`${name}#${finding.severity}#${finding.code}#${finding.path ?? ""}`);
    });' "$1" > "$2"
}
n=0
for f in $files; do
  n=$((n + 1))
  while [ "$(jobs -rp | wc -l)" -ge "${GATE_JOBS:-4}" ]; do sleep 0.2; done
  lint_one "$f" "$parts/$(printf '%06d' "$n")" &
done
wait
[ "$(ls "$parts" | wc -l)" -eq "$n" ] || { echo "t6 lint: a file left no result"; exit 2; }
cat "$parts"/* > "$obs"
rm -r "$parts"
echo "t6 lint: $count organisms linted"
ratchet $G/known-failures/lint.txt "$obs"
