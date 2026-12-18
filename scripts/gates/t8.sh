#!/usr/bin/env bash
# T8 gate: the recorded cost of every std goldens case holds (P-092, EXEC-COST-1). Every goldens file with a <file>.cost.json sidecar is
# checked with `orb goldens --cost check`, and the cases whose allocations rose or whose cost was not recorded are ratcheted against
# scripts/gates/known-failures/cost.txt. A time rise only warns and is not ratcheted.
set -u
. "$(dirname "$0")/ratchet.sh"
cd "${T4_ROOT:-$(dirname "$0")/../..}"
ORB=${ORB:-orb}
G=${GATES_DIR:-scripts/gates}
mkdir -p $G/.observed $G/known-failures
touch $G/known-failures/cost.txt
obs=$G/.observed/cost.txt
: > "$obs"
sidecars=$(find behaviors/lolo/spec ../almadar-behaviors/behaviors/lolo/spec -name '*.goldens.json.cost.json' 2>/dev/null | LC_ALL=C sort)
count=$(printf '%s\n' "$sidecars" | grep -c . || true)
if [ "$count" -eq 0 ]; then
  echo "t8 cost: no .cost.json sidecars found under std and almadar-behaviors specs"
  exit 2
fi
for s in $sidecars; do
  f=${s%.cost.json}
  case "$f" in
    ../*) d=${f%%/behaviors/*}; out=$(cd "$d" && $ORB goldens --cost check "${f#"$d"/}" 2>/dev/null) ;;
    *) out=$($ORB goldens --cost check "$f" 2>/dev/null) ;;
  esac
  printf '%s\n' "$out" | awk -v f="$f" '/^fail  /{ sub(/^fail  /, ""); print f "#" $0 }' >> "$obs"
  if ! printf '%s\n' "$out" | grep -qE '^(pass|fail|skip)  '; then
    echo "$f#FILE" >> "$obs"
  fi
done
echo "t8 cost: $count files cost-checked"
ratchet $G/known-failures/cost.txt "$obs"
