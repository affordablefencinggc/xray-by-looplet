# N-07 analysis: three-phase-wording (run unchanged)

PASS: 6 checks at desktop 1280x800 and 6 at tablet 834x1112, 2 captures a size, 0 browser errors (the run's HEAD is recorded as 81d74f9e1 in its evidence).

It checks: a three-phase circuit whose way phase is not stated: the result says the phase comparison could not be checked, names the circuit, board and way, gives the advice ("record three ways, one each for L1, L2 and L3, or identify the 3-pole device in the way equipment fields. The supplied records do not show which arrangement applies, so this tool cannot tell."), and the draft and the sentence survive a reload.

`h1/three-phase-wording.mjs` is a **byte-identical copy** of `proof/growth/2026-10-26-3phase-wording/h1/three-phase-wording.mjs` (SHA-256 starts 3ce80f1afe6f, checked with `cmp`). NOTHING was edited.

Words searched for renaming before trusting it: Every locator word it uses is found or is built from pieces the passing run still finds. It proves the sentence APPEARS; it does not follow the advice: nothing in it records a device and looks again (see the scenario).

Run on 2026-11-08 on the integration tip 81d74f9e1 (wave 117), one browser job at a time on my dev server (port 8127): `cd h1` then `node three-phase-wording.mjs http://127.0.0.1:8127/` (the chains are `run-chain.sh` and `run-chain-derived.sh` in `../2026-11-08-n07-analysis/`).

Console output of the run (first lines):

```
{
  "result": "PASS",
  "branch": "feature/proof-n07-analysis-1108",
  "commit": "81d74f9e13b8485cc1b2716b022780a4ff4ffccd",
  "runs": [
    {
      "name": "desktop-1280x800",
      "checks": 6,
      "screenshots": 2
    },
    {
      "name": "tablet-834x1112",
      "checks": 6,
      "screenshots": 2
```

Captures in this folder: 4 PNG. Opened: `h1/runs/tablet-834x1112/00-phase-unknown.png`. Not opened: the other three. What the journey proves, what it leaves short and the verdict: `../2026-11-08-n07-analysis/README.md`.
