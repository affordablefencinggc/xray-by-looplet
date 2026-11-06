# Batched 3D change: shadow of cut-away geometry, plane position past 1e12, Discard focus and status (wk-r14, 2026-11-07)

Branch `feature/fix-3d-batch-1107` from the integration tip `7983a9667`. Three fixes, each its own commit, each test first (a test red on the unfixed source, green after, red again with the fix broken on purpose and the file
restored byte for byte), by the chief's decision of 2026-11-07. Dev server 127.0.0.1:8121 (started and stopped by this worker), headless Chromium, desktop 1280x800 and tablet 834x1112, real pointer and keyboard input, synthetic fixtures only.
Nothing was pushed or merged.

| Fix | Commit | Source files changed | New test suite (to register) |
|---|---|---|---|
| (a) a section removes the shadow of the geometry it removes (Design 3D view) | `74a91d7462bd262d6339e1ac730fedf681871217` | `src/studio/architect/Architect3D.tsx` (one line) | `src/studio/architect/architect3dClipShadows.test.ts` |
| (b) a section plane position past 1e12 says what is wrong and leaves the cut as it was | `3e39e3487b9da60db52cf27210ddb977f0121b79` | `src/studio/sectionPlaneInput.ts` (new), `src/studio/ModelSectionControls.tsx` (hook-in) | `src/studio/sectionPlaneInput.test.ts` |
| (c) Discard on the Render page keeps focus on a named region and says what happened | `c21ad2386098b3d462e684c91dfdd114bb8023aa` | `src/studio/RenderStudio.tsx` | `src/studio/renderDiscard.scope.test.ts` |

## Correction to the R-03 note (read before the numbers)

The 2026-11-05 R-03 package said the Model viewer (`SourceModelViewer.tsx` line 588) also leaves cut-away walls casting shadow. It does not: that file has no shadow map and no shadow-casting light at all (`tests/source-model-viewer-no-shadow.txt`:
`grep -i shadow` finds nothing; its two lights are plain DirectionalLights). `clipShadows` there would do nothing, so `SourceModelViewer.tsx` was NOT edited. Only the Design 3D view (`Architect3D.tsx`) had the defect; `SourceBuildingViewer.tsx`
already set `clipShadows` (line 486).

## (a) Shadow of removed geometry

- Defect: `Architect3D.tsx` line 497 gave the section planes to the solids' materials but never set `clipShadows`, so a wall the section removed still shaded the ground and floor.
- Fix: `material.clipShadows = true;` in that statement.
- Tests, in the order they were run:
  1. `src/studio/architect/architect3dClipShadows.test.ts` keeps the line in place: red before (`tests/a-unit-red-before-fix.log`), green after (`a-unit-green.log`), red with the fix broken (`a-unit-red-fix-broken.log`).
  2. The browser journey `browser/clip-shadows-journey.mjs` (own copy of the R-03 independent ray caster, `browser/journey-geometry.mjs`, byte-identical to `proof/growth/2026-11-05-r03-section-caps/browser/journey-geometry.mjs`; the R-03 fixture design restored through the real Restore control)
     cuts the design twice: a plane typed into the control (axis Y, negative side, -0.075 m, so every wall goes) and a six-face section box whose Y maximum face is dragged by a real pointer to about 1.5 m. From the canvas pixels it reads the ground the sun reaches only because the cut removed
     the walls that shaded it ("ghost" pixels, from the independent model), the ground the sun always reaches, the ground the cut design still shades, and the uncut view's own shadows.
     - Before the fix (`browser/clip-shadows-before-fix.json`): 4 of 26 checks red, exactly `removed-walls-cast-no-shadow` for both cuts at both sizes: ground the cut leaves in the sun is drawn at luminance 200.9 against 228.5 (desktop) and 228.4 (tablet), a gap of 27.6 (allowed 2.0).
     - After the fix (`clip-shadows-after-fix.json`): 26 of 26 pass; the same ground reads 228.0 (gap 0.5 desktop, 0.4 tablet). The ground the cut design still shades stays at 200.9 and the uncut view keeps its shadows (so the fix is not "shadows off").
     - With the fix broken on purpose (`clip-shadows-fix-broken.json`): the same 4 red.
     - `browser/clip-shadows-before-fix-first-attempt.json` is the first red run, kept: its box cut was at 0.5 m, where no remaining wall shades bare ground, so my `remaining-geometry-still-shades` check could not be satisfied; I moved the drag to 1.5 m and lowered one sample threshold; nothing else changed.
- Captures opened: `runs/before-fix/P1-plane-minus-0.075-desktop-1280x800.png` (the walls are gone and a grey wall-shaped shadow lies to the right of the slab), `runs/after-fix/P1-plane-minus-0.075-desktop-1280x800.png` (the same cut, shadow gone),
  `runs/after-fix/B1-box-y-max-dragged-tablet-834x1112.png` (ring cut at about 1.5 m, caps, and only a short shadow strip left for the wall stubs).

## (b) Plane position past 1e12

- Defect: typing 10000000000000 into "Section plane position" raised an uncaught `Error: Invalid model section plane` from `ModelSectionControls.tsx` line 25 through `modelSection.ts` line 45; the field fell back and the page kept working, but there was no sentence.
- Fix: new `src/studio/sectionPlaneInput.ts` (`checkPlaneOffset`, `SECTION_PLANE_LIMIT`); `ModelSectionControls.tsx` imports it, keeps one `useState`, checks the typed value before `updatePlane`, and shows one `role="alert"` line: "The plane position can be at most 1,000,000,000,000 m either way. The cut is unchanged."
  (units are the ones the field shows). `modelSection.ts` is unchanged and still refuses what the check refuses (a unit test says so).
- Tests: `src/studio/sectionPlaneInput.test.ts` (4 tests): red with the module missing (`tests/b-unit-red-before-module.log`), 3 of 4 with the module and no hook-in (`b-unit-red-before-hook-in.log`), 4 of 4 after (`b-unit-green.log`), red with the handler passing the raw value again
  (`b-unit-red-fix-broken-handler.log`) and red with the module accepting everything (`b-unit-red-fix-broken-module.log`). Browser journey `browser/plane-limit-journey.mjs` (typed numbers, both sizes): before, 10 of 20 red
  (`plane-limit-before-fix.json`: uncaught error, no sentence, not announced, negative past the limit not refused, whole-run error, at both sizes); after, 20 of 20 (`plane-limit-after-fix.json`: no error, the sentence in plain words with role alert, the field keeps 1, the canvas image hash is identical before and after,
  the next valid entry 0.4 works and clears the sentence, 1000000000000 itself is accepted, -10000000000000 is refused like +10000000000000); handler broken: 4 red (the two uncaught-error checks per size); module broken: the same 10 red as before.
- Captures opened: `runs/after-fix/P1-too-large-desktop-1280x800.png` and `...-tablet-834x1112.png` (the red sentence under the plane controls; the field reads 1).

## (c) Discard on the Render page

- Defect (found by the R-14 proof, finding D1): Discard pressed from the keyboard removed the focused button with the render, keyboard focus fell to the page body, and nothing said what had happened (`RenderStudio.tsx` drew its status line only while `captured || latestRender !== null`).
- Fix, six small edits in `RenderStudio.tsx`: one `handleDiscard` for both Discard buttons (clears the render, sets the status, sets a `discarded` flag); the "Latest AI render" section gets a ref and `tabIndex={-1}` and receives focus when `discarded` turns true; the empty panel shows
  "AI render discarded from session memory." as a `role="status"` line; a new render clears the flag. Focus goes to the named region (not to a button) because the control that had focus is gone and the region is where the person was.
- Tests: `src/studio/renderDiscard.scope.test.ts` (2 tests): red before (`tests/c-unit-red-before-fix.log`), green after (`c-unit-green.log`), red with the focus move broken and with the sentence broken. Journey `browser/discard-journey.mjs` (the app's own assistant tool through the R-14 provider routes, Tab to Discard, Space, both sizes):
  before, 12 of 24 red (`discard-before-fix.json`: focus on BODY, the region not focusable, no focus ring, no sentence, Tab from BODY lands at the top of the page); after, 24 of 24 (`discard-after-fix.json`: focus on the region named "Latest AI render" with a visible ring, the sentence is a role=status text, Tab continues below the region,
  a new render clears the sentence, a reload leaves neither); focus move broken: 8 red (focus-stays, named, visible indicator, tab-continues at both sizes); sentence broken: 2 red (`status-says-what-happened` at both sizes).
- Captures opened: `runs/after-fix/D1-after-discard-desktop-1280x800.png` and `...-tablet-834x1112.png` (the panel has the dark focus ring and reads "AI render discarded from session memory.").

## Gates

- `node --experimental-strip-types --test` over the 105 existing tests that read the three touched viewer files plus the three new suites: 105 of 105 (`tests/touched-file-tests.log`); `tsc --noEmit` clean after each fix (`tests/*-typecheck.log`).
- Not run on this branch: the full `node scripts/run-src-tests.mjs` (it refuses until the three new suites are registered in `scripts/src-test-files.json`, which the chief owns) and `npm run build`.

## Rows that expire, by both methods, read on the COMMITTED tree after each commit (`tests/a-expiry.txt`, `b-expiry.txt`, `c-expiry.txt`, `code-list-rows.txt`)

- After (a): R-01, R-02 (rows.mjs package, `Architect3D.tsx`) and R-03 (register text).
- After (b): unchanged (`ModelSectionControls.tsx` and `modelSection.ts` are named only by R-03).
- After (c): R-07, R-08 (`RenderStudio.tsx`, both methods). R-04 also names `RenderStudio.tsx` but is partial.
- Final, on `c21ad2386`: 24 verified rows, 20 current, 4 expired (R-01, R-02, R-07, R-08); 74 ticked rows outside the package, 73 current, 1 expired (R-03). R-05 is NOT expired: `SourceModelViewer.tsx` and `SourceBuildingViewer.tsx` were not edited.

## Observations, not changed

- The lifecycle legend still overlaps the 3D canvas in the Design workspace (visible in every capture here).
- A roof cannot be capped in the authored model: the Roof schema has no thickness (`model.ts` 195-212) and the roof surface is single-sided triangles (`Architect3D.tsx` 476-487); only the fascia and gutter prisms are closed. A model limit, for the owner list.

## Limits

Development browser only (headless Chromium, 1280x800 and 834x1112, real pointer and keyboard); one synthetic design for the section journeys; the shadow reading uses ground pixels outside the slab only; the Discard focus target is a region, not a button; no production, native or Jev-reviewed claim.
The re-proof of the three rows this batch expires follows in `proof/growth/2026-11-07-reprove-R-01`, `-R-02` and `-R-03`.

Not opened: the other captures of each run (`runs/fix-broken*`, the remaining before/after pairs, the P0 and D1 focus captures); they are the same views as the ones opened and their numbers are in the evidence JSON.
