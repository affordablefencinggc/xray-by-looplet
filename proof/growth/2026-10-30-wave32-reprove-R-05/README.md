# R-05 re-proof on the wave 32 tree (2026-10-30, re-proof worker for the chief xray-engine-ad)

Row: **R-05 Source-linked 3D inspection**

Why: wave 32 changed files this row lists or depends on since its last pin (`18612d62`): src/studio/SourceBuildingViewer.tsx (wave 32 changes, commit 8649b7593: the building viewer's failure text goes through safeErrorText; it also reaches Studio.tsx). Harnesses reach Visualise > 3D viewer > Existing building visualisation on the bundled Ruffles reconstruction, real pointer clicks on the 3D canvas, and the drawing-evidence panel.

Result: **PASS at desktop 1280x800 and tablet 834x1112 for both harnesses, 0 browser errors, 0 failures.**

## What was run

- Code commit `f18496c0` (HEAD of the clone C:/repos/xray-engine-b0, branch `merge/wave-1030s`, the chief's merge clone). No product code changed for the run: the harness evidence records the source tree clean under src (where it records it). Nothing installed. The chief's dev server on 127.0.0.1:8140; installed Chrome or Playwright Chromium as the harness chooses, headless; real pointer and keyboard input; TEMP and TMP inside the clone, throwaway profiles removed by the harness.
- Harness: Both harnesses `browser/r05-pick-kinds.mjs` and `browser/r05-pick-evidence.mjs`, copied unchanged (cmp identical) from `proof/growth/2026-10-30-design-button-reprove-R-05/browser` (which are byte-identical to the `2026-10-30-framing-junction-reprove-R-05` copies; the register's last pin line names the design-button package).
- Command: `node proof/growth/2026-10-30-wave32-reprove-R-05/browser/r05-pick-kinds.mjs http://127.0.0.1:8140/` (log `browser/kinds-green.log`, evidence `browser/r05-kinds-green.json`, captures `runs-kinds/`) and then `node proof/growth/2026-10-30-wave32-reprove-R-05/browser/r05-pick-evidence.mjs http://127.0.0.1:8140/` (log `browser/green.log`, evidence `browser/r05-green.json`, captures `runs/`); both exit 0 at the first attempt, one after the other. Recorded source commit f18496c0a53e7103ae7909b0d87e7c788c4b959c, srcChanges empty. The model is the bundled Ruffles reconstruction (public/models/ruffles), a public sample already in the repository.

## Results and hand checks

r05-pick-kinds: 12 real pointer picks, one of every part kind, at each size, each offering exactly its source references and showing the referenced sheet with the highlighted region equal to the model file's region: column post-0, roof roof-main-south, wall south-main-solid-3 (Page 13, 'Front dwelling wall; horizontal extent traced.', box left 18.05 top 61.28 width 27.37 height 0.71 percent, equal to the model file's region), door garage-lift, fence fence-0, skylight (south at desktop, north at tablet), slab porch-slab, solar panel (solar-1-0 desktop, solar-0-0 tablet), trim enclosure-window-jamb0, window return-window, room room-bed (picked from the Rear view), fixture fixture-linen (picked from the Front view); the assumptions list opens with 8 assumptions all shown word for word with the PDF SHA-256. r05-pick-evidence: three roof picks per size (main east roof plane, front cross south roof plane, east south roof plane) with their references, e.g. main east roof plane offers 'Page 16 . inferred' and 'Page 18 . dimensioned' and its region box (left 26.62, top 39.01, width 16.88, height 37.95 percent) equals the model file's region; the assumptions panel opens. Both PASS, failures [], browser errors [].

## Against the previous evidence

Both evidence JSON files were compared with the `2026-10-30-design-button-reprove-R-05` files (r05-kinds-green.json and r05-green.json) with the volatile keys dropped: no difference at all in either, so every pick, offered reference, region box, view name and the tablet's different skylight and solar picks are identical to the previous pin. The capture file names are the same as before.

## Captures

Opened with the Read tool: runs-kinds/desktop-1280x800/11-room-room-bed.png (Visualise > 3D viewer, Existing building visualisation, 'Prepared reconstruction' selected, the Ruffles model in the Rear view with '272 source-linked parts', the right-hand drawing-evidence panel showing Page 13 'Ground plan: full dwelling' with a highlighted box around Bed 2), runs-kinds/tablet-834x1112/03-wall-south-main-solid-3.png (the page 13 ground plan with the front dwelling wall's line highlighted at the lower-middle of the plan, 'Page 13 . traced' in the evidence selector, single-column layout), and runs/desktop-1280x800/02-pick-roof-front-cross-south.png (the roof picked in the 3D view, the panel titled 'front cross south roof plane, roof . inferred', the building-part selector, and the source sheet below). All three are inside their viewport with no overlap; the 'Report a problem' bar sits at the bottom. The remaining captures (the other kinds and the assumptions captures) were not opened individually.

## Limits

As in the row. Headless browser on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval. The chief applies the register text.

## Proposed register text (append to the row)

Re-run and pinned 2026-10-30 on the wave 32 tree (src/studio/SourceBuildingViewer.tsx changed): both harnesses PASS in headless Chrome at desktop 1280x800 and tablet 834x1112, 0 browser errors; the 12 pointer picks, their references and regions, and the three roof picks are identical to the previous pin.

Code commit `f18496c0`. Code: `src/studio/SourceBuildingViewer.tsx`; `src/studio/sourceBuilding.ts`; `public/models/ruffles/source-building.json`. Re-proof: `proof/growth/2026-10-30-wave32-reprove-R-05/README.md`.
