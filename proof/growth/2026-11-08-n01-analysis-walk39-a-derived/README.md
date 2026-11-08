# N-01 analysis: item-a-proof (DERIVED copy)

FAIL, further on: TimeoutError waiting for the label "Nominal voltage (V) source reference" at line 164; the field is now "Supply nominal voltage (V) source reference". An earlier version of this copy, with both places swapped, showed the refusal sentence the page gives now: "Not calculated: Enter Run 1 Nominal voltage (V) source reference; Run 1 Load current (A) source reference; Run 1 Route length (m) source reference; Run 1 Cable drop (mV per amp per metre) source reference; Run 1 Allowed drop (% of nominal) source reference." So the sentence says "Nominal voltage" and the field says "Supply nominal voltage".

It checks: Walk 39 item A.

`h1/item-a-proof.mjs` is a DERIVED copy of `proof/growth/2026-10-26-walk39-electrical-a/h1/item-a-proof.mjs` (original SHA-256 starts 6e2207b78b46). It differs in exactly this: the label used to FILL the voltage run field changed from "Nominal voltage (V)" to "Supply nominal voltage (V)" (one place; the later check of the refusal sentence keeps the old word because the sentence still says it) and the failure message of the five-references check extended with the refusal text the page shows. The exact change is `h1/diffs/item-a-proof.mjs.diff` (`diff -u`); the first line of the copy says it is derived.

Words and hooks searched for renaming before trusting it: Not updated further (voltage drop, not identity).

Run on 2026-11-08 on the integration tip 133d7f58a (wave 115), one browser job at a time on my dev server (port 8127): `cd h1` then `node item-a-proof.mjs http://127.0.0.1:8127/` (the chains are `run-chain*.sh` in `../2026-11-08-n01-analysis/`).

Console output of the run (first lines):

```
green desktop FAIL locator.inputValue: Timeout 45000ms exceeded.
Call log:
  - waiting for locator('form[data-electrical-worksheet]').locator('fieldset:has(> legend:text-is("Voltage drop"))').first().locator('fieldset:has(> legend:text-is("Run 1"))').getByLabel('Nominal voltage (V) so
node:internal/modules/run_main:107
    triggerUncaughtException(
    ^
locator.inputValue: Timeout 45000ms exceeded.
Call log:
  - waiting for locator('form[data-electrical-worksheet]').locator('fieldset:has(> legend:text-is("Voltage drop"))').first().locator('fieldset:has(> legend:text-is("Run 1"))').getByLabel('Nominal voltage (V) so
    at C:\repos\xray-engine-w-editor\proof\growth\2026-11-08-n01-analysis-walk39-a-derived\h1\item-a-proof.mjs:164:140
    at viewport (C:\repos\xray-engine-w-editor\proof\growth\2026-11-08-n01-analysis-walk39-a-derived\h1\item-a-proof.mjs:164:45)
    at async file:///C:/repos/xray-engine-w-editor/proof/growth/2026-11-08-n01-analysis-walk39-a-derived/h1/item-a-proof.mjs:210:29 {
  log: [
    `  - waiting for locator('form[data-electrical-worksheet]').locator('fieldset:has(> legend:text-is("Voltage drop"))').first().locator('fieldset:has(> legend:text-is("Run 1"))').getByLabel('Nominal voltage (
```

Captures in this folder: 1 PNG. Opened: `h1/out/green-desktop-refusal.png`, written by the earlier version of this copy: the voltage-drop refusal beside the voltage section reads "Not calculated: Enter Run 1 Nominal voltage (V) source reference; Run 1 Load current (A) source reference; ..." above the button "Calculate voltage drop". What the journey proves, what it leaves short and the verdict: `../2026-11-08-n01-analysis/README.md`.
