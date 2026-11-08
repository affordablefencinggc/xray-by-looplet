# N-01 analysis: n01-register-edges (run unchanged)

FAIL: TimeoutError waiting for `[data-circuit-rename-error]` to be visible (`inspectNotice`, line 125, called at line 272).

It checks: renaming a listed circuit to an id that is already used elsewhere is refused with a visible, focused sentence.

`h1/n01-register-edges.mjs` is a **byte-identical copy** of `proof/growth/2026-10-26-n01-register-edges/h1/n01-register-edges.mjs` (SHA-256 starts 1f02fbbbe6ce, checked with `cmp`). NOTHING was edited.

Words and hooks searched for renaming before trusting it: Behaviour moved, not a word: since cb3171a02 ("adopt schedule ids and retain visible validation") a new listed circuit whose id matches a schedule-only id is ADOPTED and shows no refusal, so the notice this journey waits for does not appear. The adoption journey (`../2026-11-08-n01-analysis-register-adoption/`) is its successor. Not derived.

Run on 2026-11-08 on the integration tip 133d7f58a (wave 115), one browser job at a time on my dev server (port 8127): `cd h1` then `node n01-register-edges.mjs http://127.0.0.1:8127/` (the chains are `run-chain*.sh` in `../2026-11-08-n01-analysis/`).

Console output of the run (first lines):

```
node:internal/modules/run_main:107
    triggerUncaughtException(
    ^
locator.waitFor: Timeout 30000ms exceeded.
Call log:
  - waiting for locator('[data-circuit-rename-error]') to be visible
    at inspectNotice (C:\repos\xray-engine-w-editor\proof\growth\2026-11-08-n01-analysis-register-edges\h1\n01-register-edges.mjs:125:16)
    at journey (C:\repos\xray-engine-w-editor\proof\growth\2026-11-08-n01-analysis-register-edges\h1\n01-register-edges.mjs:272:25)
    at async file:///C:/repos/xray-engine-w-editor/proof/growth/2026-11-08-n01-analysis-register-edges/h1/n01-register-edges.mjs:359:41 {
  log: [
    "  - waiting for locator('[data-circuit-rename-error]') to be visible"
  ],
  name: 'TimeoutError'
}
```

Captures in this folder: 1 PNG. Opened: `h1/runs-green/desktop-1280x800/rename-refusal-notice.png` (written before the failing step): the row SYNTH-LGT-1 with the alert "Circuit id SYNTH-LGT-1 appears more than once in the circuit list (ids ignore case), so it cannot be renamed without ambiguity. Remove or rename one of the rows first." What the journey proves, what it leaves short and the verdict: `../2026-11-08-n01-analysis/README.md`.
