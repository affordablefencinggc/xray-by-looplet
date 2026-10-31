# D-07 re-proof (w-editor): title blocks, after the C-12 placed notes

Run date: 2026-10-31 (local).
Code under test: `a1ae387ec28231681b980eec1570db93e80df3f3` on `feature/editor-c12-notes` (clone C:/repos/xray-engine-w-editor): the C-12 (a) code commit `b361f04ad` merged with the integration tip `8584a22a5` (wave 43). The run recorded a clean source tree (`source.changes` empty).
Result: PASS at desktop 1280x800 and tablet 834x1112: the harness prints 'D-07 acceptance passed at desktop-1280x800 and tablet-834x1112.' (exit 0); it records no per-check list, as in the previous run.

## Why this re-run

C-12 (a) changed ArchitectInspector.tsx (one import and one line that mounts the Notes panel), which D-07 lists, so the register row's proof expired (proof-expiry on the branch: C-05, C-06, C-10 and D-07 expired, 52 of 56 ticked rows current).

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-wave43-reprove-D-07/browser/` (each file compared with cmp: equal): `browser/d07-title-blocks.mjs` (SHA-256 `480d6bad0a527ff8899aab7b0bdf6b012d77ccdfd71dc63330b3f9ee2f811bb5`). Command, against this clone's own vite dev server on port 8127, headless Chromium, TEMP inside the clone: `node proof/growth/2026-10-31-c12-reprove-D-07/browser/d07-title-blocks.mjs http://127.0.0.1:8127/`. Console output and evidence JSON in `browser/` (browser/d07-title-blocks.json, browser/d07-title-blocks.out.txt).

## Comparison with the last run

The evidence JSON equals the previous run's (`proof/growth/2026-10-31-wave43-reprove-D-07/browser/d07-title-blocks.json`) with times, host, node version, ports, commits, hashes, random ids, dates and file byte counts dropped (node_modules/.cache/compare-evidence.mjs): no difference. Captures: 10 captures: 7 byte for byte equal to the previous run's, 3 differ. The three are tablet 01-short-values.png, 04-restored.png and 05-after-reload.png, and each differs in one pixel (x 268, y 351) according to the pixel diff: an anti-aliasing difference, not a content change. The desktop captures hold no differing pixel. I did not open the differing ones: one pixel cannot change what a check reads.

## Proposed register wording

D-07 remains verified on code commit `a1ae387ec28231681b980eec1570db93e80df3f3`. Title blocks behave as before; C-12 (a) adds placed notes, which this row does not cover.

Pin: Code commit `a1ae387ec28231681b980eec1570db93e80df3f3`. Code: `src/studio/architect/titleBlock.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/ArchitectInspector.tsx`; `src/studio/architect/titleBlock.test.ts`. Re-proof: `proof/growth/2026-10-31-c12-reprove-D-07/README.md`. New behaviour: `proof/growth/2026-10-31-c12-notes-entity/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
