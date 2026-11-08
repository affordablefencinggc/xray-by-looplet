# N-07 analysis: phase-audit-wave1 (run unchanged)

FAIL: AssertionError at line 210: the phase cards do not contain "Circuits C1, C2, C3, C4". The card text printed in the failure shows "Circuits on this board C1, C2, C3, C4 Circuits including fed boards C1, C2, C3, C4 Direct connected load 19 kW Connected load including fed boards 19 kW Demand Unknown ... L1 connected 11 kW L2 connected 5 kW L3 connected 3 kW Largest imbalance 72.7% (L1 to L3) Your threshold 20% Threshold source SYNTHETIC DESIGN NOTE N-02 Within threshold No".

It checks: the phase balance cards (connected load per phase, the largest imbalance, the supplied threshold and its source), the board ways and spare card, the way phase and equipment cards and the circuit-to-board join, with no sideways overflow at desktop and tablet.

`h1/browser/phase-audit-wave1.mjs` is a **byte-identical copy** of `proof/growth/2026-10-26-n-phase-audit-fixes/h1/browser/phase-audit-wave1.mjs` (SHA-256 starts bd7eeeae2587, checked with `cmp`). NOTHING was edited.

Words searched for renaming before trusting it: Moved: "Circuits C1, C2, C3, C4" is now "Circuits on this board C1, C2, C3, C4" (Walk 39 item B added the fed-board rollup lines "Circuits including fed boards" and "Direct connected load"). Derived copy with that one token changed: `../2026-11-08-n07-analysis-audit-fixes-derived/`.

Run on 2026-11-08 on the integration tip 81d74f9e1 (wave 117), one browser job at a time on my dev server (port 8127): `cd h1/browser` then `node phase-audit-wave1.mjs http://127.0.0.1:8127/` (the chains are `run-chain.sh` and `run-chain-derived.sh` in `../2026-11-08-n07-analysis/`).

Console output of the run (first lines):

```
node:internal/modules/run_main:107
    triggerUncaughtException(
    ^
AssertionError [ERR_ASSERTION]: phase cards missing Circuits C1, C2, C3, C4: Board DB-1 Feed No supply stated Circuits on this board C1, C2, C3, C4 Circuits including fed boards C1, C2, C3, C4 Direct connected 
    at journey (file:///C:/repos/xray-engine-w-editor/proof/growth/2026-11-08-n07-analysis-audit-fixes/h1/browser/phase-audit-wave1.mjs:210:15)
    at async file:///C:/repos/xray-engine-w-editor/proof/growth/2026-11-08-n07-analysis-audit-fixes/h1/browser/phase-audit-wave1.mjs:276:33 {
  generatedMessage: false,
  code: 'ERR_ASSERTION',
  actual: false,
  expected: true,
  operator: '==',
  diff: 'simple'
}
Node.js v24.19.0
```

Captures in this folder: 0 PNG. Opened: no captures (the run stopped before its first capture). What the journey proves, what it leaves short and the verdict: `../2026-11-08-n07-analysis/README.md`.
