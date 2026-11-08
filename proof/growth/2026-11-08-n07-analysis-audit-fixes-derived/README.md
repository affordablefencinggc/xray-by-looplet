# N-07 analysis: phase-audit-wave1 (DERIVED copy)

PASS: 8 checks at desktop 1280x800 and 8 at tablet 834x1112, 4 captures a size, 0 browser errors; the evidence records the run's HEAD 81d74f9e13b8485cc1b2716b022780a4ff4ffccd and the SHA-256 of the five source files it ran on.

It checks: the phase balance cards, the board ways and spares, the way phase and equipment cards, the phase-unknown disclosure and the join, with no sideways overflow.

`h1/browser/phase-audit-wave1.mjs` is a DERIVED copy of `proof/growth/2026-10-26-n-phase-audit-fixes/h1/browser/phase-audit-wave1.mjs` (original SHA-256 starts bd7eeeae2587). It differs in exactly this: the board card word "Circuits C1, C2, C3, C4" changed to "Circuits on this board C1, C2, C3, C4". The exact change is `h1/browser/diffs/phase-audit-wave1.mjs.diff` (`diff -u`); the first line of the copy says it is derived.

Words searched for renaming before trusting it: One token (see the diff). Nothing else in the journey is stale.

Run on 2026-11-08 on the integration tip 81d74f9e1 (wave 117), one browser job at a time on my dev server (port 8127): `cd h1/browser` then `node phase-audit-wave1.mjs http://127.0.0.1:8127/` (the chains are `run-chain.sh` and `run-chain-derived.sh` in `../2026-11-08-n07-analysis/`).

Console output of the run (first lines):

```
{
  "result": "PASS",
  "source": {
    "branch": "feature/proof-n07-analysis-1108",
    "checkoutCommit": "81d74f9e13b8485cc1b2716b022780a4ff4ffccd",
    "runtimeSourceCommit": "81d74f9e13b8485cc1b2716b022780a4ff4ffccd",
    "runtimeFileSha256": {
      "src/studio/industries/electrical/ElectricalDraftResult.tsx": "ac3fc5903e642d5dfa44c75fc8e05b78e77cf383eef57bb29d4e57d8cf7e87fd",
      "src/studio/industries/electrical/LoadScheduleImportBox.tsx": "ae94530e938a57124aa757d8ceb90cf07dfd987a0cc37f3286de23259dbdaa2b",
      "src/studio/industries/electrical/circuitBoardJoin.ts": "bea1828dcb5d45a1cf6d50a73edad9a11c0693654d667598972bb5bc574982e3",
      "src/studio/industries/electrical/csvTable.ts": "bb9c71ef019f39c4ef726de8530094a990fda6ee3eca9679499c44c8451b2272",
      "src/studio/industries/industryDrafts.css": "28b4df0f4370da17001438c3747661fb482f5524111a1f67d3dd541fccbfc65d"
    },
    "note": "H0 source at the committed branch tip."
```

Captures in this folder: 8 PNG. Opened: `h1/runs-green/desktop-1280x800/02-board-total-and-spares.png`. Not opened: the other seven. What the journey proves, what it leaves short and the verdict: `../2026-11-08-n07-analysis/README.md`.
