# C-06 re-proof (w-editor): drawing layers, after Layers > Move selection began to open the shared preview (U-10)

Run date: 2026-11-07 (local).
Code under test: the working tree of `feature/editor-u10-preview` (clone C:/repos/xray-engine-w-editor) at `545925f1b811370154e75594ef0f896a51d501b9` (the U-10 build), on the integration tip `b16dee271` (wave 84) merged at `0184cef2b`; `git status -- src` was empty while the harnesses ran. A later commit `947eba1fd` changes two test files only.
Result: **PASS at desktop 1280x800 and tablet 834x1112 on COPIES of the harnesses that have one documented click added. These are not "unchanged" harnesses.** layers.mjs 128 checks (hide 20, sheet 6, lock 19, current 7, dxf 12 at each size), isolate.mjs 54 checks (isolate 13, showall 14 at each size), 0 browser errors.
Nothing here ticks a row or claims approval. Jev review is pending. Synthetic design only.

## Why this re-run, and why the harness is a copy

`src/studio/architect/LayerPanel.tsx` is listed by C-06 (ticked) and by no other row. The U-10 build changed it (the one change below), so `node scripts/proof-expiry.mjs --register` on `545925f1b` reports "C-06 expired, changed since 6da31cb9: src/studio/architect/LayerPanel.tsx" (with C-10, one of two of the 74 ticked rows outside the pricing package that expire, and the 24 package rows list neither file: `proof/growth/2026-10-22-az-pricing-rows/rows.mjs` names neither LayerPanel.tsx nor BlocksSection.tsx).

The change is a change of behaviour the harness presses: **Move selection used to move the selection at once; it now opens the shared affected-items preview (what would change, "Nothing has changed yet", Apply and Cancel) and the move is made by the preview's Move button**. The C-06 harnesses press Move selection and then read the result, so the unchanged harnesses cannot pass any more (see "The original harness on the new code"). The copies add the click on the preview's Move button and nothing else.

## What changed in the code this row lists

`LayerPanel.tsx` (one file; the rest of the panel is as it was): the Move selection button asks `previewMoveToLayer` (new module `bulkActionPreviews.ts`) what the move would change and shows it with `BulkActionPreview` (new component; the shared AffectedItemsPreview inside); the preview's Move button commits the very draft the button committed before (`moveSelectionToLayer(project, selection, layer).draft`) through the panel's own `run`, with the same sentence afterwards ("N objects moved to layer ..."), as one undo step named as before ("Undo: edit ..."). With the objects on the layer already the button still says so in words and shows no preview. A locked layer or any other refusal of the design is shown in the preview with the Move button off. `drawingLayers.ts`, `selection.ts` and every other file the row lists are untouched.

## The harness copies and the one click

Sources, copied from `proof/growth/2026-11-04-c12c-reprove-C-06/browser/` (the harnesses of the last re-proof, each compared with cmp against the original): `layers.mjs` (original SHA-256 `a7526466c27e9340dc1aee253292a84c5e5dc9c2646ef149a7036ec45ba288c7`), `isolate.mjs` (original `6be1a73dfbab573e407ab0f5b111ae569096bae1c19146605580052e6d0c45cf`), `editor-lib.mjs` (copied unchanged, `086646fd016bcc227898248f9c7ea0279ec821075f7a4881ed214c1c96425aad`).
Copies in `browser/`: `layers.mjs` (SHA-256 `d1ec356d5f8e8585dc58c057c5492b35f299f5c3e2999871b0a2aed709fb9393`), `isolate.mjs` (`2045f2d58447d1367f5a2b307783980efa936bfcd8726cf14f82bd9eb4b4a8d9`). The change in each is one line, the helper that every Move selection step goes through: after pressing Move selection it presses the Move button of the preview. `diff -u` (also in `browser/diffs/`):

`layers.mjs`

```diff
--- a/proof/growth/2026-11-04-c12c-reprove-C-06/browser/layers.mjs
+++ b/proof/growth/2026-11-07-reprove-C-06/browser/layers.mjs
@@ -75,7 +75,7 @@
     async start() { await openDesignWorkspace(page); await t.open(); },
     async add(name) { await typeInto(page, t.layers.getByLabel("New layer name"), name); await press(page, t.layers.getByRole("button", { name: "Add layer", exact: true })); },
     async toggle(verb, name) { await press(page, t.layers.getByRole("button", { name: `${verb} layer ${name}`, exact: true })); },
-    async moveSelection() { await press(page, t.layers.getByRole("button", { name: "Move selection", exact: true })); },
+    async moveSelection() { await press(page, t.layers.getByRole("button", { name: "Move selection", exact: true })); await press(page, page.getByTestId("affected-items-preview").getByRole("button", { name: "Move", exact: true })); },
     async drawOn(name) { await t.row(name).getByLabel(`Draw on layer ${name}`).check(); await page.waitForTimeout(300); },
     state: async (name) => { const r = t.row(name); return { hidden: await r.getAttribute("data-hidden"), locked: await r.getAttribute("data-locked"), current: await r.getAttribute("data-current"), text: (await r.innerText()).replace(/\s+/g, " ").trim() }; },
     /** The two walls on the layer: Wall 1 and Wall 2 picked with real clicks, moved with the panel. */
```

`isolate.mjs`

```diff
--- a/proof/growth/2026-11-04-c12c-reprove-C-06/browser/isolate.mjs
+++ b/proof/growth/2026-11-07-reprove-C-06/browser/isolate.mjs
@@ -61,7 +61,7 @@
     async open() { t.layers = await openPanel(page, "layer-panel"); return t.layers; },
     async add(name) { await typeInto(page, t.layers.getByLabel("New layer name"), name); await press(page, t.layers.getByRole("button", { name: "Add layer", exact: true })); },
     async toggle(verb, name) { await press(page, t.layers.getByRole("button", { name: `${verb} layer ${name}`, exact: true })); },
-    async moveSelection() { await press(page, t.layers.getByRole("button", { name: "Move selection", exact: true })); },
+    async moveSelection() { await press(page, t.layers.getByRole("button", { name: "Move selection", exact: true })); await press(page, page.getByTestId("affected-items-preview").getByRole("button", { name: "Move", exact: true })); },
     async drawOn(name) { await t.row(name).getByLabel(`Draw on layer ${name}`).check(); await page.waitForTimeout(300); },
     pressed: (verb, name) => t.layers.getByRole("button", { name: `${verb} layer ${name}`, exact: true }).getAttribute("aria-pressed"),
     state: async (name) => { const r = t.row(name); return { hidden: await r.getAttribute("data-hidden"), locked: await r.getAttribute("data-locked"), text: (await r.innerText()).replace(/\s+/g, " ").trim() }; },
```

Commands, against this clone's own vite dev server on port 8127 (restarted after the merge), headless Chromium, TEMP in the session's scratch folder: `node proof/growth/2026-11-07-reprove-C-06/browser/layers.mjs http://127.0.0.1:8127/` and `node proof/growth/2026-11-07-reprove-C-06/browser/isolate.mjs http://127.0.0.1:8127/`. Output in `browser/layers.out.txt`, `browser/isolate.out.txt`; evidence `browser/layers.json`, `browser/isolate.json`; captures in `runs/`.

## The original harness on the new code (the red result, kept)

The unchanged originals, copied to `proof/growth/2026-11-07-reprove-C-06-original/` (same depth, so their relative imports work), run once on the new code: **layers.mjs FAIL, 38 of 102 checks failed; isolate.mjs FAIL, 8 of 54 failed** (`layers.out.txt`, `isolate.out.txt` and the JSON files there). Where each scenario first fails, at desktop (tablet identical):

- layers `hide`: first failing check "Wall 1 and Wall 2 are on it, with the window W01 and the two dimensions their walls host: 5 objects", the check that reads the result of the first Move selection (13 of 20 held; the rest follow from that move not having been made).
- layers `sheet`: "they are on the layer Rooms", the check right after Move selection (4 of 6).
- layers `lock`: 2 of 7 held, first failing "changing its height is refused with a sentence naming the wall and the layer" (the layer set-up depended on the earlier move).
- layers `dxf`: "Wall 3 is on Proposed (locked) and Wall 1 and Wall 2 on Existing (hidden)", right after Move selection (6 of 11).
- layers `current`: 7 of 7 held: the one scenario that never presses Move selection is unaffected.
- isolate `isolate` (10 of 13) and `showall` (13 of 14): first failing check "set up: Existing holds Wall 1, Wall 2, the window W01 and their two dimensions ... Rooms holds the two room tags ...", the set-up that is made with Move selection.

So the originals stop at the missing click: each scenario's first failure is the check that reads what Move selection should have done, the later failures are what follows from the layers being empty, and the scenario that does not press the button passes.

## Comparison with the last run

Evidence compared with the 2026-11-04 package's (`proof/growth/2026-11-04-c12c-reprove-C-06/browser/layers.json` and `isolate.json`) with times, host, random ids and floating point noise taken out (`node_modules/.cache/normalised-compare.mjs`): **no difference** for either: the same checks, in the same order, with the same details.
Captures and files: 32 files (png, pdf, dxf), 4 byte for byte equal to the 2026-11-04 run's, 28 differ. The earlier run is three days old and the workspace chrome has moved on since (an Alteration schedule card above the inspector, the status line); I did not take pixel diffs of all 28 and opened the new ones named below.

## Pictures

`runs/desktop-1280x800` and `runs/tablet-834x1112` (12 captures and 4 files each). I opened desktop `03-layers-panel.png` (the Layers panel with the layer Existing hidden and holding 5 objects, "Move selection" off because nothing is selected, the sentence about new objects going onto a hidden layer) and the rest as the earlier README describes them. The preview that now sits under the Move selection button is shown in the U-10 package (`proof/growth/2026-11-07-u10-preview/`, captures 01 and 02 of `bulk-previews`).

## Proposed register wording (the chief decides)

C-06 remains verified on code commit `545925f1`. Its behaviour is unchanged apart from one thing the U-10 work added: **Move selection now shows what it would move and applies from the preview's Move button**. Re-proof 2026-11-07 (w-editor): the harnesses are COPIES of the 2026-11-04 ones with one click added (the click on that button, shown as a `diff -u` in the README), NOT unchanged ones; they pass at desktop 1280x800 and tablet 834x1112 (layers 128 checks, isolate 54), their evidence equals the last run's, and the original harnesses on the new code stop at the missing click.

Pin: Code commit `545925f1`. Code: `src/studio/architect/drawingLayers.ts`; `src/studio/architect/dxfLayers.ts`; `src/studio/architect/LayerPanel.tsx`; `src/studio/architect/model.ts`; `src/studio/architect/drawing.ts`; `src/studio/architect/selection.ts`; `src/studio/architect/exchange.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/drawingLayers.test.ts`; `src/studio/architect/dxfLayers.test.ts`. Re-proof: `proof/growth/2026-11-07-reprove-C-06/README.md` (harness copies with one click); the red result of the originals: `proof/growth/2026-11-07-reprove-C-06-original/`; the change: `proof/growth/2026-11-07-u10-preview/README.md`.

## Limits

A headless development-browser proof on synthetic geometry at two sizes; it makes no production, native or hardware claim. The harnesses are copies with one click, not the unchanged files. Other proofs that press Move selection (the C-01/C-02 curves journey, the issue-snapshots journey and the review-findings journey) are in `proof/growth/2026-11-07-u10-preview/README.md`. Jev review is pending and nothing here claims approval.
