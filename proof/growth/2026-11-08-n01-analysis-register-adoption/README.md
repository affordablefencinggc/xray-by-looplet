# N-01 analysis: n01-register-adoption (run unchanged)

FAIL: AssertionError "every node label and detail fits its measured SVG clip width" (1 !== 0) at desktop, after the adoption steps and the refusal-status step had run.

It checks: a saved duplicate registry row adopts the schedule id without changing linked records, a refusal keeps the previous result and says so, and the diagram's labels fit their clips with the long id's ellipsis and the circuit id kept whole.

`h3/n01-register-adoption.mjs` is a **byte-identical copy** of `proof/growth/2026-10-26-n01-register-edges/h3/n01-register-adoption.mjs` (SHA-256 starts 606e8b7ee74f, checked with `cmp`). NOTHING was edited.

Words and hooks searched for renaming before trusting it: THE DERIVED COPY (`h3-derived/`, five label assertions turned into recorded checks, exact change in `h3-derived/diffs/n01-register-adoption.mjs.diff`) names what the page shows at desktop: the over-clip label is "Load not supplied - SYNTH-PUMP-1" (203.7 against 202); the long node label is "Source - SYNTHET...WWWWW" (the middle is shortened, the journey expected a trailing ellipsis); the short way label is "Way 4 on DB-1 - SYNTH-LGT-1" (it fits, so no ellipsis); the full id stays in the title (143 characters) and the circuit id stays whole. The derived run then fails at line 447 waiting for `[data-electrical-error]` after a voltage run with no length (a voltage-drop step, not identity; I did not look at what the page shows there).

Run on 2026-11-08 on the integration tip 133d7f58a (wave 115), one browser job at a time on my dev server (port 8127): `cd h3` then `node n01-register-adoption.mjs http://127.0.0.1:8127/` (the chains are `run-chain*.sh` in `../2026-11-08-n01-analysis/`).

Console output of the run (first lines):

```
node:internal/modules/run_main:107
    triggerUncaughtException(
    ^
AssertionError [ERR_ASSERTION]: every node label and detail fits its measured SVG clip width
1 !== 0
    at journey (file:///C:/repos/xray-engine-w-editor/proof/growth/2026-11-08-n01-analysis-register-adoption/h3/n01-register-adoption.mjs:422:12)
    at async file:///C:/repos/xray-engine-w-editor/proof/growth/2026-11-08-n01-analysis-register-adoption/h3/n01-register-adoption.mjs:464:41 {
  generatedMessage: false,
  code: 'ERR_ASSERTION',
  actual: 1,
  expected: 0,
  operator: 'strictEqual',
  diff: 'simple'
}
```

Console output of the derived run (`h3-derived/n01-register-adoption.mjs.out.txt`, first lines):

```
RECORDED desktop-1280x800 DOES NOT HOLD: svg-labels-over-clip (original asserts none) [{"text":"Load not supplied - SYNTH-PUMP-1","width":203.6766357421875,"available":202}]
RECORDED desktop-1280x800 DOES NOT HOLD: long node label ends with an ellipsis (original asserts true) "Source - SYNTHET...WWWWW"
RECORDED desktop-1280x800 holds: full long id remains in the SVG title 143
RECORDED desktop-1280x800 DOES NOT HOLD: short way label contains an ellipsis (original asserts true) "Way 4 on DB-1 - SYNTH-LGT-1"
RECORDED desktop-1280x800 holds: fitting circuit id remains complete in the way label "Way 4 on DB-1 - SYNTH-LGT-1"
node:internal/modules/run_main:107
    triggerUncaughtException(
    ^
locator.innerText: Timeout 30000ms exceeded.
Call log:
  - waiting for locator('form[data-electrical-worksheet="true"]').locator('[data-electrical-error]')
    at journey (C:\repos\xray-engine-w-editor\proof\growth\2026-11-08-n01-analysis-register-adoption\h3-derived\n01-register-adoption.mjs:447:68)
```

Captures in this folder: 5 PNG. Opened: the three captures of the derived run (`h3-derived/runs-green/desktop-1280x800/`): `new-row-adoption.png` (Listed circuit 9 carries the adopted id SYNTH-LOAD-1), `refusal-status.png` ("Not calculated: Circuit id SYNTH-LGT-2 already appears in another record (circuit ids are compared without case). Remove or rename one of the rows before saving.", the previous result still shown below) and `diagram-labels.png` (the 12 row diagram). Not opened: the two captures of the unchanged run (the same two steps). What the journey proves, what it leaves short and the verdict: `../2026-11-08-n01-analysis/README.md`.
