# N-01 analysis: n01-edge-cases (run unchanged)

FAIL: TimeoutError. The journey stops inside `linkedRecords`, which first adds a containment route by clicking the button named "Add route" in the "Containment routes" group; that button no longer exists.

It checks: a registry rename carries into the linked load, way, containment route, protection, test and cable records, blank and duplicate ids are refused without changing linked records, and the diagram draws each load once.

`browser/n01-edge-cases.mjs` is a **byte-identical copy** of `proof/growth/2026-10-25-n01-edge-case-followup/browser/n01-edge-cases.mjs` (SHA-256 starts 82af092d4221, checked with `cmp`). NOTHING was edited. The same bytes are in `proof/growth/2026-10-26-n01-ambiguous-rename-followup/browser/n01-edge-cases.mjs` (checked with `cmp`).

Words and hooks searched for renaming before trusting it: Renamed word: "Add route" is now "Add measured plan route", and the page disables it unless a measured plan route is selected, so a route can no longer be made in a design with no plan. Also changed: the hook `data-electrical-diagram-scroll-note` (now `data-electrical-diagram-fit-note`), "Route circuits" (now "Route circuits (comma separated)"). The journey was NOT updated: the new `2026-11-08-n01-analysis-rename-scenario` seeds its route through the saved draft instead, and `probe/rename-coverage.ts` in `../2026-11-08-n01-analysis/` covers the rename of every record type at the logic level.

Run on 2026-11-08 on the integration tip 133d7f58a (wave 115), one browser job at a time on my dev server (port 8127): `cd browser` then `node n01-edge-cases.mjs http://127.0.0.1:8127/` (the chains are `run-chain*.sh` in `../2026-11-08-n01-analysis/`).

Console output of the run (first lines):

```
node:internal/modules/run_main:107
    triggerUncaughtException(
    ^
locator.scrollIntoViewIfNeeded: Timeout 25000ms exceeded.
Call log:
  - waiting for locator('form[data-electrical-worksheet]').locator('fieldset:has(> legend:text-is("Containment routes"))').getByRole('button', { name: 'Add route', exact: true })
    at click (C:\repos\xray-engine-w-editor\proof\growth\2026-11-08-n01-analysis-edge-cases\browser\n01-edge-cases.mjs:47:17)
    at add (C:\repos\xray-engine-w-editor\proof\growth\2026-11-08-n01-analysis-edge-cases\browser\n01-edge-cases.mjs:56:9)
    at linkedRecords (C:\repos\xray-engine-w-editor\proof\growth\2026-11-08-n01-analysis-edge-cases\browser\n01-edge-cases.mjs:208:23)
    at async green (C:\repos\xray-engine-w-editor\proof\growth\2026-11-08-n01-analysis-edge-cases\browser\n01-edge-cases.mjs:273:3)
    at async file:///C:/repos/xray-engine-w-editor/proof/growth/2026-11-08-n01-analysis-edge-cases/browser/n01-edge-cases.mjs:435:10 {
  log: [
    `  - waiting for locator('form[data-electrical-worksheet]').locator('fieldset:has(> legend:text-is("Containment routes"))').getByRole('button', { name: 'Add route', exact: true })`
  ],
```

Captures in this folder: 0 PNG. Opened: no captures (the run stopped before its first capture). What the journey proves, what it leaves short and the verdict: `../2026-11-08-n01-analysis/README.md`.
