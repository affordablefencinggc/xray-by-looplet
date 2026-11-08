# N-01 analysis: item-a-proof (run unchanged)

FAIL: TimeoutError in `voltageValues` (line 83) waiting to fill the field labelled "Nominal voltage (V)".

It checks: Walk 39 item A: with no drawings or schedules there is nothing to compare, the diagram fits the visible panel, the source node is a source reference, a voltage-drop refusal names all five missing source references and keeps the previous results.

`h1/item-a-proof.mjs` is a **byte-identical copy** of `proof/growth/2026-10-26-walk39-electrical-a/h1/item-a-proof.mjs` (SHA-256 starts 6e2207b78b46, checked with `cmp`). NOTHING was edited. It takes `<baseUrl> <outDir> --green`.

Words and hooks searched for renaming before trusting it: Renamed: the field is now "Supply nominal voltage (V)" (a typed power factor field, "Power factor (typed, 0 to 1)", and a shared "Source for the figures on this run" box were added to the run). The hook `data-electrical-diagram-scroll-note` is only used there as a negative check. Derived copy: `../2026-11-08-n01-analysis-walk39-a-derived/`.

Run on 2026-11-08 on the integration tip 133d7f58a (wave 115), one browser job at a time on my dev server (port 8127): `cd h1` then `node item-a-proof.mjs http://127.0.0.1:8127/` (the chains are `run-chain*.sh` in `../2026-11-08-n01-analysis/`).

Console output of the run (first lines):

```
green desktop FAIL locator.fill: Timeout 45000ms exceeded.
Call log:
  - waiting for locator('form[data-electrical-worksheet]').locator('fieldset:has(> legend:text-is("Voltage drop"))').first().locator('fieldset:has(> legend:text-is("Run 1"))').getByLabel('Nominal voltage (V)', 
node:internal/modules/run_main:107
    triggerUncaughtException(
    ^
locator.fill: Timeout 45000ms exceeded.
Call log:
  - waiting for locator('form[data-electrical-worksheet]').locator('fieldset:has(> legend:text-is("Voltage drop"))').first().locator('fieldset:has(> legend:text-is("Run 1"))').getByLabel('Nominal voltage (V)', 
    at voltageValues (C:\repos\xray-engine-w-editor\proof\growth\2026-11-08-n01-analysis-walk39-a\h1\item-a-proof.mjs:83:75)
    at async viewport (C:\repos\xray-engine-w-editor\proof\growth\2026-11-08-n01-analysis-walk39-a\h1\item-a-proof.mjs:142:7)
    at async file:///C:/repos/xray-engine-w-editor/proof/growth/2026-11-08-n01-analysis-walk39-a/h1/item-a-proof.mjs:209:29 {
  log: [
    `  - waiting for locator('form[data-electrical-worksheet]').locator('fieldset:has(> legend:text-is("Voltage drop"))').first().locator('fieldset:has(> legend:text-is("Run 1"))').getByLabel('Nominal voltage (
```

Captures in this folder: 0 PNG. Opened: no captures. What the journey proves, what it leaves short and the verdict: `../2026-11-08-n01-analysis/README.md`.
