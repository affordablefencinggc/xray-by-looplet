# R-08 Viewpoint snapshots: re-run on current integration (w-services, 2026-10-29)

Acceptance: "Snapshot retains camera, selection, model revision and annotation."

Base: integration e36bd114, branch `feature/review3d-rows`. At the time of the run the only uncommitted change under `src` was a test file
(`src/studio/modelViewSnapshot.test.ts`, the new R-07 tests); no application code differed from e36bd114. The harness
`browser/r08-current-reproof.mjs` is codex-b's (proof/growth/2026-10-28-r08-current-reproof), unchanged; outputs go here.

## Run

Headless Playwright Chromium, bundled Ruffles reconstruction, desktop 1280x800 and tablet 834x1112, dev server 127.0.0.1:8131:
a part is selected with a real click, display options and camera changed with real input, the view recorded with a note on the Render page,
everything changed again, the record restored from the Render page, the page reloaded and the record restored again, a PNG exported, and a
different source drawing shows no record.

- `browser/r08-current-green.json` and `browser/green.log`: PASS, 2 walks, 48 checks, 14 captures, 2 PNG exports (`exports/`).
- Captures read: all 14 under `runs/` (recorded state, the Render page's record with its note, restore button, restored view, record after
  reload, restored after reload, different source with no record).
- No expected-red run was repeated here; codex-b's package has the red runs for this harness.

## Limits (unchanged)

- Only the prepared reconstruction and the automatic plan trace can record a view; an authored design and the source-linked components
  cannot (Record camera says why).
- "Model revision" is the scene SHA-256 of the model shown, not a revision number.

## Final re-run on the branch code

Re-run at aecf38d9b (branch tip with the R-06, R-07 and R-11 code; clean source tree), dev server 127.0.0.1:8131: PASS, 2 walks, 48 checks, 14 captures, 2 PNG exports (`browser/green.log`). All 14 captures read again: the
recorded wireframe view with "main east roof plane" selected, the record with the note "Check the north corner" and "Selected part:
roof-main-east", the restored view, the record after reload, and the different drawing showing "Not recorded".

## Re-run at the wave 12 merge (1d8b7ab31)

Run at code commit `1d8b7ab31`: wave 12 (`05937e5d9`) merged into `feature/review3d-rows` (`ac9ad8855`) plus the designed-model PNG footer fix; clean source tree, fresh dev
server 127.0.0.1:8131 started after the last branch change and warmed with two page loads. PASS, 2 walks, 48 checks, 14 captures, 2 PNG exports (`browser/r08-current-green.json`, `browser/green.log`). Captures read
again, and the exported recorded view (Ruffles wireframe with its note "Check the north corner").

## Citation for a tick

Code commit `1d8b7ab31`. Code: `src/studio/modelViewSnapshot.ts`; `src/studio/RenderStudio.tsx`; `src/studio/SourceBuildingViewer.tsx`; `src/studio/SourceModelViewer.tsx`;
`src/studio/traceRecord.ts`; `src/studio/modelViewSnapshot.test.ts`. Proof: `proof/growth/2026-10-29-review3d-R-08/README.md`.

## Proposed register wording (R-08)

partial, proposed for the chief's decision on verified for the supported viewers. "On the bundled Ruffles reconstruction at desktop 1280x800
and tablet 834x1112, a recorded view keeps the camera, the part selected with a pointer click, the display options, the model's scene SHA-256
and the typed note; it is restored from the Render page, survives a reload and restores again; another drawing shows no record. Re-run at
1d8b7ab31: proof/growth/2026-10-29-review3d-R-08/README.md. Remaining: authored designs and the source-linked components cannot record a view."
