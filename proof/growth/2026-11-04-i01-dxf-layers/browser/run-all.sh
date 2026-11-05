#!/usr/bin/env bash
# The whole I-01 evidence sequence, in the order it was run, against a dev server that is already running.
# Usage (from the repository root):  bash proof/growth/2026-11-04-i01-dxf-layers/browser/run-all.sh http://127.0.0.1:8125/
# Writes browser/run-all.out.txt (one line per step). Needs a clean tracked tree (the expected-red runs refuse to start otherwise).
set -u
URL="${1:-http://127.0.0.1:8125/}"
HERE="$(cd "$(dirname "$0")" && pwd)"
PKG="$(dirname "$HERE")"
LOG="$HERE/run-all.out.txt"
: > "$LOG"
step() { echo "$(date -u +%H:%M:%SZ) $*" | tee -a "$LOG"; }

step "baseline I-01 (unchanged harness)"
node "$HERE/i-exchange-baseline.mjs" "$URL" > "$HERE/i-exchange-baseline.out.txt" 2>&1; step "  exit=$?"
rm -rf "$PKG/runs/phone-390x844"   # the unchanged harness also runs a phone context; phone is outside the evidence policy, its captures are not kept
step "baseline C-06 layers (unchanged harness)"
node "$HERE/layers-baseline.mjs" "$URL" > "$HERE/layers-baseline.out.txt" 2>&1; step "  exit=$?"
step "green journey"
node "$HERE/i01-layers.mjs" "$URL" > "$HERE/green.out.txt" 2>&1; step "  exit=$?"
for s in desktop-1280x800 tablet-834x1112; do
  step "reader tamper check $s"
  node "$PKG/readers/tamper-check.mjs" "$s" "proof/growth/2026-11-04-i01-dxf-layers/readers/tamper-check-$s.json" > "$PKG/readers/tamper-check-$s.out.txt" 2>&1; step "  exit=$?"
done
for v in names-null entity-layer frozen-flag locked-flag export-units import-inches import-hidden import-locked import-membership; do
  step "expected red $v"
  node "$HERE/i01-layers.mjs" "$URL" "--expect-red=$v" > "$HERE/expect-red-$v.out.txt" 2>&1; step "  exit=$?"
done
step "ALL-DONE"
