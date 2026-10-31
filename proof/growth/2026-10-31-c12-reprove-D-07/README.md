# D-07 re-proof (w-editor): title blocks, after the C-12 placed notes, on the tree with wave 49 (I-10)

Run date: 2026-10-31 (local).
Code under test: `53d02c46d579c015f1a3f65c85792568cae569a8` on `feature/editor-c12-notes` (clone C:/repos/xray-engine-w-editor): the C-12 (a) code commit `b361f04ad` merged with the integration tips `8584a22a5` (wave 43) and `b6709958e` (wave 49, I-10). The run recorded a clean source tree (`source.changes` empty). This replaces an earlier run of the same harnesses on the tree before wave 49.
Result: PASS at desktop 1280x800 and tablet 834x1112: the harness prints 'D-07 acceptance passed at desktop-1280x800 and tablet-834x1112.' (exit 0); it records no per-check list, as in the previous runs.

## Why this re-run

C-12 (a) changed ArchitectInspector.tsx (one import and one line that mounts the Notes panel), which D-07 lists, so the register row's proof expired (proof-expiry on the branch after the wave 49 merge: C-05, C-06, C-10 and D-07 expired, 53 of 57 ticked rows current). The chief asked for one re-proof on the post-I-10 tree.

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-wave43-reprove-D-07/browser/` and byte-identical to codex-1's newest copies (d07-title-blocks.mjs) in `proof/growth/2026-10-31-i10-reprove-D-07/browser/` (each file compared with cmp: equal): `browser/d07-title-blocks.mjs` (SHA-256 `480d6bad0a527ff8899aab7b0bdf6b012d77ccdfd71dc63330b3f9ee2f811bb5`). Command, against this clone's own vite dev server on port 8127, headless Chromium, TEMP inside the clone: `node proof/growth/2026-10-31-c12-reprove-D-07/browser/d07-title-blocks.mjs http://127.0.0.1:8127/`. Console output and evidence JSON in `browser/` (browser/d07-title-blocks.json, browser/d07-title-blocks.out.txt).

## Comparison with the last run

The evidence JSON equals codex-1's I-10 re-proof (`proof/growth/2026-10-31-i10-reprove-D-07/browser/d07-title-blocks.json`) with times, host, node version, ports, commits, hashes, random ids, dates and file byte counts dropped (node_modules/.cache/compare-evidence.mjs): no difference. Captures: 10 captures: 5 byte for byte equal to codex-1's I-10 re-proof captures (all five desktop ones), 5 differ (all five tablet ones, 386 pixels each, spread over the page, x 58 to 783, y 25 to 1092, according to the pixel diff). I opened tablet 01-short-values.png: the sheet A-101 with its title block (project name, address, sheet number, revision) and the External CAD references card of wave 49 below the CAD exchange row; the 386 pixels are fine anti-aliasing differences and nothing a check reads. The other four tablet captures differ by the same count and were not opened.

## Proposed register wording

D-07 remains verified on code commit `53d02c46d579c015f1a3f65c85792568cae569a8`. Title blocks behave as before; C-12 (a) adds placed notes, which this row does not cover.

Pin: Code commit `53d02c46d579c015f1a3f65c85792568cae569a8`. Code: `src/studio/architect/titleBlock.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/ArchitectInspector.tsx`; `src/studio/architect/titleBlock.test.ts`. Re-proof: `proof/growth/2026-10-31-c12-reprove-D-07/README.md`. New behaviour: `proof/growth/2026-10-31-c12-notes-entity/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
