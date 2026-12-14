# Sourced by the gate scripts: `ratchet <known> <observed>` runs `orb gate` from the package root. With GATE_ROOT and
# GATE_LEDGER set (absolute, the ledger inside GATE_ROOT) it runs from GATE_ROOT with --ledger, so a known line whose gap
# is not open in that ledger is refused.
gate_rel() { node -e 'console.log(require("path").relative(process.argv[1], process.argv[2]))' "$1" "$2"; }
ratchet() {
  if [ -n "${GATE_LEDGER:-}" ]; then
    local known observed ledger
    known=$(gate_rel "$GATE_ROOT" "$PWD/$1")
    observed=$(gate_rel "$GATE_ROOT" "$PWD/$2")
    ledger=$(gate_rel "$GATE_ROOT" "$GATE_LEDGER")
    (cd "$GATE_ROOT" && $ORB gate "$known" "$observed" --ledger "$ledger")
  else
    $ORB gate "$1" "$2"
  fi
}
