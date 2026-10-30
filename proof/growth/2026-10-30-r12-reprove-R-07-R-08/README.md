# R-07 and R-08 re-run on the R-12 branch (w-services, 2026-10-30)

Rows: **R-07 Materials, lighting and render views** and **R-08 Viewpoint snapshots** (they share one package and one journey).

Why: `node scripts/proof-expiry.mjs` on `feature/review3d-r12-federation` lists both as expired: "changed since ba07277b:
src/studio/persistence/adversarialStores.test.ts". R-12 adds its saved alignment store (`xray:model-federation`) to that suite (commit
`58f24459c`: one adversarial adapter and the key family in the covered list). The suite's guard fails for any persisted key family it does not
cover, so the change cannot move to another file. No file the two journeys drive changed (`SourceBuildingViewer.tsx`,
`SourceModelViewer.tsx`, `modelViewSnapshot.ts`, `RenderStudio.tsx`, `traceRecord.ts`, `componentsRecord.ts` are untouched).

Result: PASS at desktop 1280x800 and tablet 834x1112, 0 browser errors, 40 captures and 6 exports, the same walks, checks and figures as
the pinned run.

## What was run

- Code commit `3861c6b5d` on `feature/review3d-r12-federation` (integration `7683fbe5d`, wave 29, plus R-12). Clone
  `C:\repos\xray-engine-w-services`; clean source tree (the evidence's `source.changes` is empty); nothing installed; my own vite dev server
  127.0.0.1:8131 restarted after the merges; headless Chromium; real pointer and keyboard input.
- Harness: `browser/r07-r08-all-surfaces.mjs` with its three walks `r08-record-restore.mjs`, `design-views-button.mjs`,
  `components-views.mjs` and `button-lib.mjs`, copied unchanged from `proof/growth/2026-10-25-r08-record-restore/browser` (`git show
  HEAD:<path>`, each checked with `cmp`). They write beside themselves, so this package holds the new evidence and the pinned package is
  untouched.
- Command: `node proof/growth/2026-10-30-r12-reprove-R-07-R-08/browser/r07-r08-all-surfaces.mjs http://127.0.0.1:8131/`, log
  `browser/r07-r08-all-surfaces.log`, exit 0: Ruffles reconstruction PASS 14 captures; authored design shown with Show my design PASS 14
  captures; source-linked components of demo-house.dxf PASS 12 captures (through the local development CAD engine); merged
  `browser/r07-r08-all-surfaces.json` PASS, 40 captures.

## Against the pinned evidence

Each evidence file compared with the pinned package's (`proof/growth/2026-10-25-r08-record-restore/browser/*.json`), times, hosts, commits,
hashes and ids dropped: the same result, the same steps, the same capture and export counts (40 and 6). What differs is volatile: project
and part ids, clock times, the design's scene digest (a fresh demonstration design per run), the absolute canvas hashes (each still equals
its own record-time hash, which is what the walks check), and camera positions in the third decimal after a pointer drag (18.645 then
18.646 m; the record and the restore agree with each other in both runs).

## Captures opened

- `runs/desktop-1280x800/04-restored-in-model.png`: the Ruffles Prepared reconstruction restored in Model: wireframe, the roof off, the
  part "main east roof plane" selected with its drawing evidence on the right.
- `runs/tablet-834x1112/05-design-record-after-reload.png`: the Render page after a reload with the authored design: Camera brief
  Recorded (Authored design, perspective), Restore camera in Model, the Model camera snapshot with "Selected part: slab-... Note: Check the
  stair corner".
- `runs/tablet-834x1112/04-components-restored.png`: the source-linked components of demo-house.dxf restored: wireframe, component
  DOOR_900MM . A-DOOR . A2 selected and highlighted.

## Proposed register text (append to each row; the chief pins)

R-07: Re-run 2026-10-30 on the R-12 branch (w-services; `src/studio/persistence/adversarialStores.test.ts` changed for the federation
store): PASS in headless Chromium at desktop 1280x800 and tablet 834x1112, 0 browser errors, the same walks and figures as the previous pin.
Code commit `3861c6b5d`. Code: `src/studio/modelViewSnapshot.ts`; `src/studio/SourceBuildingViewer.tsx`; `src/studio/SourceModelViewer.tsx`;
`src/studio/buildingAppearance.ts`; `src/studio/recordedViewPng.ts`; `src/studio/componentsRecord.ts`; `src/studio/showDesignInViewer.ts`.
Re-proof: `proof/growth/2026-10-30-r12-reprove-R-07-R-08/README.md`.

R-08: the same sentence. Code commit `3861c6b5d`. Code: `src/studio/modelViewSnapshot.ts`; `src/studio/RenderStudio.tsx`;
`src/studio/renderViewTarget.ts`; `src/studio/SourceBuildingViewer.tsx`; `src/studio/SourceModelViewer.tsx`; `src/studio/traceRecord.ts`;
`src/studio/componentsRecord.ts`; `src/studio/showDesignInViewer.ts`; `src/studio/ShowDesignButton.tsx`; `src/studio/viewerSectionBounds.ts`.
Re-proof: `proof/growth/2026-10-30-r12-reprove-R-07-R-08/README.md`.

The two rows share the package `proof/growth/2026-10-25-r08-record-restore`: pin both with the same code commit in one pin-verify run.

## Limits

As in the rows. Headless Chromium on a development server; the components through the local development CAD engine on a synthetic fixture.
No production, native, hardware or customer-data claim. Jev review pending; not an approval.
