# C-10 re-proof (w-editor): blocks and attributes, after Make block and Redefine from selection began to open the shared preview (U-10)

Run date: 2026-11-07 (local).
Code under test: the working tree of `feature/editor-u10-preview` (clone C:/repos/xray-engine-w-editor) at `545925f1b811370154e75594ef0f896a51d501b9` (the U-10 build), on the integration tip `b16dee271` (wave 84) merged at `0184cef2b`; `git status -- src` was empty while the harness ran. A later commit `947eba1fd` changes two test files only.
Result: **PASS at desktop 1280x800 and tablet 834x1112 on a COPY of the harness that has two documented lines added. It is not the "unchanged" harness.** c10.mjs 86 checks (make 18, redefine 11, explode 4, dxf 10 at each size), 0 browser errors.
Nothing here ticks a row or claims approval. Jev review is pending. Synthetic design only.

## Why this re-run, and why the harness is a copy

`src/studio/architect/BlocksSection.tsx` is listed by C-10 (ticked) and by no other row. The U-10 build changed it, so `node scripts/proof-expiry.mjs --register` on `545925f1b` reports "C-10 expired, changed since 0fc9451f: src/studio/architect/BlocksSection.tsx" (with C-06, one of two of the 74 ticked rows outside the pricing package that expire; the 24 package rows list neither file).

The change is one of behaviour the harness presses: **Make block and Redefine from selection used to apply at once; they now open the shared affected-items preview (the shapes taken, the block added, its instance, what the plan will look like, "Nothing has changed yet", Apply and Cancel) and the change is made by the preview's button**. The C-10 harness presses them and reads the result at once, so the unchanged harness cannot pass (see "The original harness on the new code"). The copy adds the click on the preview's button at the two places the harness presses these buttons, and nothing else.

## What changed in the code this row lists

`BlocksSection.tsx` only: the Make block form's submit and the Redefine from selection button ask `previewMakeBlock` and `previewRedefineBlock` (new module `bulkActionPreviews.ts`) what they would do and show it with `BulkActionPreview` (new component); the preview's button commits the very project `defineBlock` / `redefineBlock` returned before, through the section's own `run`, and then does what the button did (select the new instance; select the instances of the redefined block), as one undo step. `blocks.ts`, `blockSchema.ts`, `dxfBlocks.ts` and the other files the row lists are untouched.

## The harness copy and the lines added

Source, copied from `proof/growth/2026-11-01-wave53-reprove-C-10/browser/c10.mjs` (original SHA-256 `f7ced8fa44554f477d8b2d6b1a9b3e9e683b8a7ab4c8cab3a2f41d60cf548c14`; the folder's `tests/read_dxf_blocks.py` is copied beside it). Copy: `browser/c10.mjs` (SHA-256 `ceba03d77b82085f1970fbb23ea811ddb64d28be03d6a40cebace4c9ac3a3e1a`). Two lines are added, one after each place that presses a button that now opens the preview (the `makeBlock` helper, which the harness calls four times, and the Redefine step). `diff -u` (also in `browser/diffs/c10.mjs.diff`):

```diff
--- a/proof/growth/2026-11-01-wave53-reprove-C-10/browser/c10.mjs
+++ b/proof/growth/2026-11-07-reprove-C-10/browser/c10.mjs
@@ -108,6 +108,7 @@
       const box = inspector(page).getByLabel("Keep the original shapes", { exact: true }); if (keepOriginals !== (await box.isChecked())) await box.setChecked(keepOriginals);
       if (beforeMake) await beforeMake();
       await press(page, inspector(page).getByRole("button", { name: "Make block", exact: true }));
+      await press(page, page.getByTestId("affected-items-preview").getByRole("button", { name: "Make block", exact: true }));
     },
     async insert(name, { x, y, turn, scale }) {
       await t.field("Insert at X mm", String(x)); await t.field("Insert at Y mm", String(y)); await t.field("Insert turn degrees", String(turn)); await t.field("Insert scale", String(scale));
@@ -200,6 +201,7 @@
     await t.field("Base point X mm", "2500"); await t.field("Base point Y mm", "-1200"); await t.field("Attributes", "NO=1, REV=X");
     await t.scrollToInspector();
     await press(page, inspector(page).getByRole("button", { name: "Redefine Tick from the selection", exact: true }));
+    await press(page, page.getByTestId("affected-items-preview").getByRole("button", { name: "Redefine", exact: true }));
     p = await t.stored();
     const def = defOf(p, "Tick");
     check("the definition now holds the two new shapes and the attributes NO and REV", def.members.length === 2 && same(def.attributes, [{ tag: "NO", defaultValue: "1" }, { tag: "REV", defaultValue: "X" }]) && def.members.some((m) => m.kind === "line" && same(m.b, [1000, 0])) && def.members.some((m) => m.kind === "circle" && m.radius === 300), def);
```

Command, against this clone's own vite dev server on port 8127, headless Chromium, TEMP in the session's scratch folder: `node proof/growth/2026-11-07-reprove-C-10/browser/c10.mjs http://127.0.0.1:8127/`. Output `browser/c10.out.txt`; evidence `browser/c10.json`; captures in `runs/`.

## The original harness on the new code (the red result, kept)

The unchanged original, copied to `proof/growth/2026-11-07-reprove-C-10-original/` (with its `tests/read_dxf_blocks.py`), run once on the new code: **FAIL, 14 of 20 checks failed** (`c10.out.txt` and `c10.json` there). At desktop (tablet identical):

- `make`: 3 of 7 held; the first failing check is "Make block stores one definition Tick of three shapes with the attribute NO (default 1), measured from the base point": the check right after the press of Make block, which has made nothing yet.
- `redefine`, `explode` and `dxf`: 0 of 1 held, "the scenario ran to its end (locator.scrollIntoViewIfNeeded: Timeout 60000ms exceeded.)": each of them starts by making the block Tick and then looks for it, and with no Apply click there is no block to find.

So the original stops at the missing click and the failures after it are what follow from the block not having been made.

## Comparison with the last run

Evidence compared with the 2026-11-01 package's (`proof/growth/2026-11-01-wave53-reprove-C-10/browser/c10.json`) with times, host, random ids and floating point noise taken out (`node_modules/.cache/normalised-compare.mjs`): **no difference**: the same checks in the same order with the same details, in both sizes.
Captures and files: 16 (png and the exported DXF), none byte for byte equal to the 2026-11-01 run's: the DXF carries identities made fresh in each run, and the workspace chrome has moved on in the six days between (an Alteration schedule card above the inspector, the status line). I opened tablet `03-redefined.png`: after Redefine the two instances are the selection ("2 objects selected: 2 blocks"), the block reads "Tick | 2 shapes | NO=1, REV=X | 2 instances", the Redefine from selection button is off (no shapes selected) and the toolbar says "Undo: change block definitions".

## Pictures

`runs/desktop-1280x800` and `runs/tablet-834x1112`: `00-make-block-form.png` (the form before Make block is pressed), `01-block-made.png`, `02-two-instances.png`, `03-redefined.png`, `04-before-explode.png`, `05-after-explode.png`, `06-block-read-from-file.png`, and `architect-design-blocks.dxf`. The previews that now come between the form and `01-block-made.png` are shown in the U-10 package (`proof/growth/2026-11-07-u10-preview/`, captures 03 and 04 of `bulk-previews`).

## Proposed register wording (the chief decides)

C-10 remains verified on code commit `545925f1`. Its behaviour is unchanged apart from one thing the U-10 work added: **Make block and Redefine from selection now show what they would change and apply from the preview's button**. Re-proof 2026-11-07 (w-editor): the harness is a COPY of the 2026-11-01 one with two lines added (the click on that button after each of the two presses, shown as a `diff -u` in the README), NOT the unchanged one; it passes at desktop 1280x800 and tablet 834x1112 (86 checks), its evidence equals the last run's, and the original harness on the new code stops at the missing click.

Pin: Code commit `545925f1`. Code: `src/studio/architect/blockSchema.ts`; `src/studio/architect/blockGeometry.ts`; `src/studio/architect/blocks.ts`; `src/studio/architect/BlocksSection.tsx`; `src/studio/architect/dxfBlocks.ts`; `src/studio/architect/model.ts`; `src/studio/architect/exchange.ts`; `src/studio/architect/drawing.ts`; `src/studio/architect/issueHistory.ts`; `src/studio/architect/annotationDelta.ts`. Re-proof: `proof/growth/2026-11-07-reprove-C-10/README.md` (harness copy with two added lines); the red result of the original: `proof/growth/2026-11-07-reprove-C-10-original/`; the change: `proof/growth/2026-11-07-u10-preview/README.md`.

## Limits

A headless development-browser proof on synthetic geometry at two sizes; it makes no production, native or hardware claim. The harness is a copy with two added lines, not the unchanged file. The previews themselves (what they list, the refusals, Cancel) are proved by the U-10 journey, not by this one: this journey makes the blocks through the preview and reads what was made. Jev review is pending and nothing here claims approval.
