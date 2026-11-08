# N-07 analysis: the 2026-10-30 panel schedule re-proof (two journeys, run unchanged)

Both are byte-identical copies of files from `proof/growth/2026-10-30-electrical-n07-panel-schedule-reproof/h1/`, run on the integration tip 81d74f9e1 (wave 117), one browser job at a time on my dev server (port 8127). NOTHING was edited.

## `h1/browser/phase-schedule.mjs` (SHA-256 starts ed106502371f): FAIL, at its last step

TimeoutError at line 276: `page.waitForFunction` waits 60 s for the multi-view-audit device frame (`inject.js` from the Codex skills folder, a hard-coded path) to load the application, and that frame cannot host the app headless. The journey's own checks (the phase cards, the board ways and spares, the way equipment cards, the phase-unknown disclosure, the survive-a-reload steps, no sideways overflow) ran before that step; it stalls on the look-only phone and tablet frames that follow them. A derived copy with that block switched off passes (`../2026-11-08-n07-analysis-schedule-reproof-derived/`). The failing run's own 8 captures were written before the stall and show the same states as the derived run's.

```
node:internal/modules/run_main:107
    triggerUncaughtException(
    ^
page.waitForFunction: Timeout 60000ms exceeded.
    at journey (C:\repos\xray-engine-w-editor\proof\growth\2026-11-08-n07-analysis-schedule-reproof\h1\browser\phase-schedule.mjs:276:16)
    at async file:///C:/repos/xray-engine-w-editor/proof/growth/2026-11-08-n07-analysis-schedule-reproof/h1/browser/phase-schedule.mjs:358:33 {
  log: [],
  name: 'TimeoutError'
```

## `h1/three-phase-wording.mjs` (SHA-256 starts 277bc1c20fe3; the 10-30 version, which differs from the 10-26 file by a pinned commit constant and the paths it writes): PASS

6 checks at desktop 1280x800 and 6 at tablet 834x1112, 2 captures a size, 0 browser errors. Its `source.commit` is the harness's own constant (b614b730c6094de2b12fa9868b89c87b63eecc19); the run's HEAD is in `source.checkoutCommit`.

```
{
  "result": "PASS",
  "branch": "feature/proof-n07-analysis-1108",
  "commit": "b614b730c6094de2b12fa9868b89c87b63eecc19",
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

The verdict and what these journeys prove and leave short: `../2026-11-08-n07-analysis/README.md`.
