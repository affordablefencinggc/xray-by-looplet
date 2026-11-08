# N-01 analysis: n01-label-fit (run unchanged)

FAIL: TimeoutError waiting for `[data-electrical-diagram-scroll-note]` in `makeFixture` (line 133).

It checks: the diagram's node labels keep the circuit id and fit their clips (round 1 of the label fit work).

`n01-label-fit.mjs` is a **byte-identical copy** of `proof/growth/2026-10-26-n01-label-fit/n01-label-fit.mjs` (SHA-256 starts c172daa8992b, checked with `cmp`). NOTHING was edited.

Words and hooks searched for renaming before trusting it: Renamed: the note that told the person to scroll sideways (`data-electrical-diagram-scroll-note`, "Scroll sideways inside this diagram to see every node.") was replaced by `data-electrical-diagram-fit-note` ("The complete diagram is fitted to this panel width.") when the diagram was fitted to the panel (Walk 39 item A). A derived copy with the hook swapped is in `../2026-11-08-n01-analysis-label-fit-derived/`.

Run on 2026-11-08 on the integration tip 133d7f58a (wave 115), one browser job at a time on my dev server (port 8127): `cd ` then `node n01-label-fit.mjs http://127.0.0.1:8127/` (the chains are `run-chain*.sh` in `../2026-11-08-n01-analysis/`).

Console output of the run (first lines):

```
node:internal/modules/run_main:107
    triggerUncaughtException(
    ^
locator.scrollIntoViewIfNeeded: Timeout 30000ms exceeded.
Call log:
  - waiting for locator('[data-electrical-diagram-scroll-note]')
    at makeFixture (C:\repos\xray-engine-w-editor\proof\growth\2026-11-08-n01-analysis-label-fit\n01-label-fit.mjs:133:63)
    at async journey (C:\repos\xray-engine-w-editor\proof\growth\2026-11-08-n01-analysis-label-fit\n01-label-fit.mjs:152:23)
    at async file:///C:/repos/xray-engine-w-editor/proof/growth/2026-11-08-n01-analysis-label-fit/n01-label-fit.mjs:221:37 {
  log: [
    "  - waiting for locator('[data-electrical-diagram-scroll-note]')"
  ],
  name: 'TimeoutError'
}
```

Captures in this folder: 0 PNG. Opened: no captures (the run stopped before its first capture). What the journey proves, what it leaves short and the verdict: `../2026-11-08-n01-analysis/README.md`.
