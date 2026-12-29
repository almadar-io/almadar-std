#!/usr/bin/env bash
# Validate gate of a behavior package: `orb validate` on every atom and `orb validate --final` on every organism, per
# topic (behaviors/lolo/<topic>), ratcheted by `orb gate` against scripts/gates/known-failures/validate.<topic>.txt
# (atoms) and final-validate.<topic>.txt (organisms), each line `<file>#<severity>#<code>#<path>  <GAP-CODE>`.
# T4_ROOT is the package root (default: this std package), so a package downstream of std runs this same script.
# GATE_ROOT and GATE_LEDGER: see ratchet.sh. VALIDATE_TOPICS narrows a run to some topics.
set -u
. "$(dirname "$0")/ratchet.sh"
HERE=$(cd "$(dirname "$0")" && pwd)
cd "${T4_ROOT:-$HERE/../..}"
PKG=$(pwd)
ORB=${ORB:-orb}
G=${GATES_DIR:-scripts/gates}
topics=${VALIDATE_TOPICS:-$(find behaviors/lolo \( -path '*/atoms/*.lolo' -o -path '*/organisms/*.lolo' \) -not -path '*-imported/*' | awk -F/ '{print $3}' | LC_ALL=C sort -u)}
if [ -z "$topics" ]; then
  echo "validate gate: no atoms or organisms found under $PKG/behaviors/lolo"
  exit 2
fi
mkdir -p "$G/.observed" "$G/known-failures"
findings() {
  node -e '
    const name = process.argv[1];
    let text = "";
    process.stdin.on("data", (c) => { text += c; });
    process.stdin.on("end", () => {
      let report;
      try { report = JSON.parse(text); } catch { console.log(`${name}#UNREADABLE`); return; }
      for (const [severity, list] of [["error", report.errors ?? []], ["warning", report.warnings ?? []]]) {
        for (const finding of list) console.log(`${name}#${severity}#${finding.code}#${finding.path ?? ""}`);
      }
    });' "$1"
}
status=0
for t in $topics; do
  for kind in atoms organisms; do
    files=$(find "behaviors/lolo/$t" -path "*/$kind/*.lolo" -not -path "*-imported/*" 2>/dev/null | LC_ALL=C sort)
    [ -z "$files" ] && continue
    if [ "$kind" = atoms ]; then label=validate; flags=""; else label=final-validate; flags="--final"; fi
    known=$G/known-failures/$label.$t.txt
    obs=$G/.observed/$label.$t.txt
    touch "$known"
    : > "$obs"
    parts=$(mktemp -d)
    n=0
    for f in $files; do
      n=$((n + 1))
      while [ "$(jobs -rp | wc -l)" -ge "${GATE_JOBS:-4}" ]; do sleep 0.2; done
      ( $ORB validate $flags --json "$f" 2>/dev/null | findings "$f" > "$parts/$(printf '%06d' "$n")" ) &
    done
    wait
    [ "$(ls "$parts" | wc -l)" -eq "$n" ] || { echo "validate gate[$t $kind]: a file left no result"; exit 2; }
    cat "$parts"/* > "$obs"
    rm -r "$parts"
    echo "validate gate[$t $kind]: $(printf '%s\n' "$files" | grep -c .) files"
    ratchet "$known" "$obs" || status=1
  done
done
exit $status
