# R-03 Section boxes and clipping: independent cap close-up, openings and voids, box move (wk-r03, 2026-11-05)

Requirement: **R-03 Section boxes and clipping** - "Clipped geometry and caps reveal intended interior sections."

Earlier proof this builds on: `proof/growth/2026-10-29-review3d-R-03/README.md` (section box, plane, number / handle / keyboard entry on the plan
trace, the prepared reconstruction and the authored design; 26, 40 and 115 cap surfaces; restored after navigation, remount and reload). Its own
words for what was missing: "caps are shown by count and pixel change, not yet by a close-up capture", and "open or non-manifold cuts are uncapped".
This package takes the first of those and the hole / opening / box-move tests the ranking note asked for.

**No application source was changed.** `git diff -- src` was empty before the green run, during it, and after every expected-red run (SHA-256 of
each edited file compared with the bytes read first). No source test was added and nothing in `scripts/` or the register was touched. Rows that expire: none.

## Step 1: what "clipped geometry and caps reveal intended interior sections" needs, and what already existed

| # | What has to be shown | Existed before this package | Closed here by |
|---|---|---|---|
| a | A section box clips the model so the inside of a known solid is visible, and what is outside the box is gone | the old harness: cap count > 0, canvas pixel hash changed, object list unchanged | an independent ray caster predicts which solid every pixel shows; between 1,890 (tablet, plane at 2.3 m) and 97,622 pixels per stage showed wall or door uncut and must not now (0 still do, every stage) |
| b | The cap fills the cut face of a solid exactly, in the right material colour | counts only; the 10-29 README says caps were not visually distinct at the default distance | cap pixels well inside the predicted cut face are painted within 14 levels of the same material and face direction left uncut (every one of them); the cut-face outline is the predicted class map; close-up captures |
| c | An opening (door, aperture) or a void (the room, a slab notch) is NOT capped | nothing | pixels that look through the open part of the cut plane show what the design says lies behind (door gap, void aperture, room, planter notch); plus a node-level check of the cap builder on a tube with a hole, a concave slab and a door gap against shoelace areas |
| d | Moving or resizing the box moves the cut | the old harness typed and dragged a face once and checked "pixels changed" | plane typed to 1.0, 0.4, 2.3, -0.075 m and a section-box face dragged by a real pointer twice; after each move the old cut face no longer shows the cap and the new one does |
| e | Read from rendered pixels or an independent reading, not the app's own state | the app's own cap count and a pixel hash | `browser/journey-geometry.mjs` (no app import): the design as plain numbers, a textbook pinhole camera, a convex-solid ray caster. It is verified against the uncut render first (class map 173,791 of 173,792 stable pixels at desktop, 172,810 of 172,810 at tablet) and the camera is checked against the viewer's Fit rule |

What was still open in the row: caps were not shown by a close-up capture, and nothing checked what a cap does at a door, an aperture or a notch.

## The design and the camera (the independent half)

`fixture/r03-section-design.json` (made by `browser/make-fixture.mjs` from the plain numbers in `browser/journey-geometry.mjs`, accepted by the app's
own `validateProject`): a closed ring of four 200 mm brick walls (6000 x 4000 mm, mitred corners, 2700 high), a door D01 (900 x 2100) in one wall,
a void aperture V01 (1200 x 1200, sill 800, no fixture) in the opposite wall, and one concave terrace slab (150 thick) with a 1000 x 700 mm planter
notch open to its edge. Lifecycle statuses (Existing, New, Repaired) are set so the viewer's default "Colors on" paints walls blue, slab green and
the door's frame and leaf amber: three hues that no other part shares. It is restored through the real Design > Restore control and its review dialog.
Synthetic; no customer plan, address or imagery.

The viewer's camera is a three.js perspective camera (field of view 38 degrees). The journey reads its position from the canvas's `data-camera-position`
and derives the point it looks at from the design alone (the centre of the design's bounding box, which is what Fit looks at). Check `camera-fit-ray`
confirms the camera sits on the Fit ray at the Fit distance computed from the design (15.160 m along (0.5109, 0.5109, 0.6913), both sizes); the uncut
class map then agrees with the render (above). After a keyboard orbit or zoom only the position changes (the target does not), and the class map is
checked again at every new camera, so a wrong camera model would fail there.

## What I ran

All in my own clone `C:/repos/xray-engine-w-services`, branch `feature/proof-r03-1105` from the integration tip
`509caae6f6d1b775b28c5495512d56ca9d22d453`, dev server `vite dev` on 127.0.0.1:8121 from that clone, headless Chromium driven by Playwright with a fresh
profile per size (WebGL via the same launch the other R harnesses use), desktop 1280x800 and tablet 834x1112, real pointer and keyboard events.

1. **Baseline**: `browser/r03-sections-baseline.mjs`, a copy of `proof/growth/2026-10-29-review3d-R-03/browser/r03-sections.mjs` (`cmp` identical,
   SHA-256 `23e7e54a9ec7d0639ebe3db06105748e0ae82f18d77acad230e614efe4890331`). `--model=design`, `--model=plan`, `--model=reconstruction`, both sizes:
   **PASS**, 10 / 12 / 272 source identities and 115 / 26 / 40 caps (`browser/baseline-design.log`, `baseline-plan.log`, `baseline-reconstruction.log`; captures
   moved to `runs-baseline/`). The first reconstruction attempt passed at desktop and then timed out waiting for hydration at the tablet boot
   (`page.waitForSelector`, 120 s; the dev server log showed one failed dynamic import); kept as `baseline-reconstruction-attempt1-tablet-boot-timeout.log`;
   the retry of the same file passed both sizes.
2. **Journey** `browser/r03-cap-journey.mjs` (green): **66 of 66 checks at desktop, 66 of 66 at tablet** (`evidence-green.json`, `source.commit`
   `509caae6f6d1b775b28c5495512d56ca9d22d453`, `source.changes` empty, captures in `runs/`). Stages, each re-read from the canvas pixels after the change:
   - **A0** uncut: camera on the Fit ray; class map agrees; reference colours measured from the uncut wall top and the sunlit slab top.
   - **A1 to A4** a section plane typed into the control (Axis Y, Negative side kept): 1.0 m (through the door and the aperture), 0.4 m (under the
     aperture sill: its gap closes, the door gap stays), 2.3 m (above both: the ring is whole), -0.075 m (inside the slab: only the lower slab is left, capped, with its notch).
   - **B1** close-up: the canvas given focus by a real click on an empty corner, six real `+` key presses (camera 5.077 m from the centre; the viewer stops at 4.6 m),
     plane back at 1.0 m: cap strips either side of the door gap, the door's jambs and leaf capped in their own colour.
   - **C0 to C2** six-face section box: camera orbited by 24 real Shift+ArrowLeft presses to azimuth -107.5 degrees (south-west), the X minimum face dragged
     with a real pointer to 1.30 m (through the door) at desktop, 1.36 m at tablet, then on to 3.22 m (through the aperture, clear of the notch).
   Check ids: `class-map` (stable pixels carry the predicted class, at least 99.5 percent), `gone`, `<region>-uncapped` (room, door gap, aperture, notch),
   `cap-fill`, `moved`, `controls` (control read-back), `object-list` (same six objects drawn after every cut), `caps-built` (the viewer's own cap count > 0),
   `box-drag-moved`, `door-members-capped`.
3. **Node-level cap geometry** `browser/cap-geometry-check.mjs` (`geometry-green.json`): the real `sectionCapSurfaces` on closed meshes built here:
   a 4x4 square tube with a 2x2 hole (cap area 12.000000 = 16 - 4, no sample point of the hole under a cap triangle, every cap vertex on the plane),
   the concave terrace slab (cap area 37.580000 = its shoelace area, notch uncovered), two wall pieces either side of a 0.9 m door gap (0.6 + 0.6, gap uncovered),
   and an open triangle (left uncapped): **8 of 8**. An authored design never gives one mesh a hole (each wall piece is its own prism), so this is the only place the hole logic is exercised.
4. **Self-walk** `browser/self-walk.mjs` (`evidence-self-walk.json`): **12 of 12** at both sizes (see Self-walk).
5. **Expected red**, one deliberate source break per run (`browser/breaks.mjs`), both sizes, run on the final harness; the harness refuses to start if `git status`
   shows a change outside this folder, applies the break, runs, restores from the bytes it read, and checks SHA-256 equality plus `git diff -- src` empty.
   The plan of which checks must go red was written in `RED_PLAN` before the red runs; **must** = has to fail at both sizes; **either** = outcome depends on a
   coincidence of geometry or a size-dependent tolerance (reason in the table); every other check has to stay green.

| Break (file) | The one change | Must go red (each at both sizes) | Either (reported) | Result |
|---|---|---|---|---|
| `no-caps` (`Architect3D.tsx`) | no cap surface is built; clipping still works | `caps-built` A1-A4 C1 C2; `cap-fill` A1-A4 B1 C1 C2; `moved` A2 A3 C2 (16 checks) | `B1:door-members-capped` (dark door interiors keep their amber hue; 60 of 67 px at desktop fails the 0.9 share, 67 of 67 at tablet passes) | exact: 16 of 16 at both sizes, 0 unpredicted (desktop 17 failed with the either, tablet 16) |
| `clipping-ignored` (`Architect3D.tsx`) | clipping planes never reach the solids' materials | `class-map`, `gone`, `cap-fill` at A1-A4 B1 C1 C2; `moved` A2 A3 A4 C2 (25 checks) | the void-region checks: where the walls left in place still leave the opening open the region reads as predicted | exact: 25 of 25 at both sizes, 0 unpredicted (desktop 35 failed, tablet 33) |
| `cap-colour-wrong` (`Architect3D.tsx`) | every cap painted magenta | `cap-fill` at all seven cuts; `moved` A2 A3 A4 C2; `A4:class-map`; `B1:door-members-capped` (13 checks) | `class-map` at A1 A2 A3 B1 C1 C2 (caps are under the 0.5 percent tolerance in the smaller pictures) | exact: 13 of 13 at both sizes, 0 unpredicted |
| `cap-over-notch` (`modelSection.ts`) | a cap is triangulated from the convex hull of its outline | `A4:notch-uncapped` (the slab is the only concave cut face) | `A4:class-map` (notch is 0.3 percent of the picture, passes) | exact: 1 of 1 at both sizes, nothing else red |
| `box-drag-ignored` (`ModelSectionControls.tsx`) | a dragged face handle changes nothing (typed numbers still work) | `box-drag-moved`, `gone`, `cap-fill` at C1 C2; `C2:moved` (7 checks) | `room-uncapped` C1 C2, `caps-built` C1 C2 | exact: 7 of 7 at both sizes, every A and B check stays green |

   Node-level reds (`geometry-expect-red-*.json`): `hole-filled` (`modelSection.ts`: holes are no longer collected) turns exactly `tube-cap-area` (16.000000 instead of 12)
   and `tube-hole-not-capped` (144 of 144 sample points covered) red; `cap-over-notch` turns exactly `slab-cap-area` (38.28 instead of 37.58) and `slab-notch-not-capped` red.
   In both runs the other six checks stay green.
6. **Experiment, not evidence** `browser/experiment-clip-shadows.mjs` (`experiment-clip-shadows.json`, `runs-experiment/`): the one-line change that stops the removed walls
   casting a shadow, tried and restored (see Defects).

## What I read myself

I opened these captures with the image reader and looked at them.

- `runs/B1-cap-closeup-door-gap-crop-desktop-1280x800.png` and `...-tablet-834x1112.png` (canvas crop enlarged 4x, nearest neighbour): the plane at 1.0 m through the door.
  A light-blue cap strip tops the wall piece on each side; between them the opening shows the amber jambs, head and leaf standing in it, with no wall-coloured fill across it;
  the cut-away wall's dark inner face is below the left cap, the green slab floor at the bottom.
- `runs/B1-section-closeup-door-desktop-1280x800.png`: the same close-up in the page (focus hint line, lifecycle legend over the lower canvas).
- `runs/C1-cap-around-door-crop-desktop-...png` and `...-tablet-...png`: box face through the door, seen from the south-west: a light-blue cap strip over the door's head, the amber door below it,
  the slab's lit and shadowed floor, the planter notch at the left.
- `runs/C2-cap-around-aperture-crop-desktop-...png` and `...-tablet-...png`: box face through the aperture: the cap strip above the opening, the strip below it, and between them the cap is absent
  (the jamb's end face is seen in shadow); the outline steps in and out exactly like the opening.
- `runs/A4-slab-cap-notch-crop-desktop-...png` and `...-tablet-...png`: plane inside the slab: the walls and door are gone, the lower slab is green and its cap has the notch, ground showing through it.
- `runs/A0-uncut-design-desktop-...png`, `A1-section-fit-desktop-...png` and `A1-section-fit-tablet-...png`, `A2-section-fit-desktop-...png`, `A3-section-fit-desktop-...png`,
  `A4-section-fit-desktop-...png` and `A4-section-fit-tablet-...png`, `C0-uncut-from-west-desktop-...png`, `C1-section-box-fit-desktop-...png`, `C2-section-box-fit-desktop-...png`, `A1-controls-tablet-...png`:
  the whole canvas in the page at each stage. A1: ring cut at 1.0 m with the door and aperture gaps; A2: aperture gap closed, door gap open; A3: unbroken ring; A4: only the notched slab; C1 and C2 as above.
  The A1 controls capture shows the Section controls (plane on, Y, Negative side, 1 m).
- Red captures: `runs-expect-red-no-caps/B1-cap-closeup-door-gap-crop-desktop-...png` and `C1-cap-around-door-crop-tablet-...png` (the same cut as green, but the cut wall tops are dark and hollow: no cap),
  `runs-expect-red-cap-colour-wrong/B1-...-desktop-...png` and `A4-slab-cap-notch-crop-tablet-...png` (magenta caps), `runs-expect-red-cap-over-notch/A4-...-desktop-...png` and `...-tablet-...png`
  (the notch filled by a cap, a dotted edge where it was), `runs-expect-red-clipping-ignored/A1-section-fit-desktop-...png` and `C1-section-box-fit-tablet-...png` (the section is on and the model is whole),
  `runs-expect-red-box-drag-ignored/C1-section-box-fit-desktop-...png` and `C2-section-box-fit-tablet-...png` (box on, nothing cut).
- `runs-experiment/A4-as-is-desktop-1280x800.png` and `A4-clipShadows-true-desktop-1280x800.png`: the same cut, the grey shadow of the removed walls to the right of the slab present in the first and gone in the second.
- Not opened one by one: the remaining captures of the same stages at the other size (`A2`, `A3`, `C0`, `C1` and `C2` fits at tablet, the `-controls-` captures other than A1 tablet, the baseline `runs-baseline/`
  captures of the three older models and the second image of each red pair). Their numbers are in the evidence and they are the same views as the ones opened.

## What I relied on

- The independent ray caster and camera in `browser/journey-geometry.mjs`, checked against the uncut render and the Fit rule before any cut is trusted.
- The viewer's default lifecycle colours (Existing `#3b6f91`, New `#287a62`, Repaired `#a66d17`, from `src/studio/architect/lifecycleAppearance.ts`) to classify pixels; checked by the uncut class map.
- The viewer's sun (a directional light at (-12, 22, 15)) for the shadow observation, and its Fit rule (direction (0.85, 0.85, 1.15), field of view 38 degrees, factor 0.9), both read from `Architect3D.tsx`.
- For `cap-fill`: a cap and an uncut face of the same material that point the same way are lit the same way, so the cap must have the colour of that uncut face. Reference: the uncut wall top for a cap facing up (caps
  78.2 to 78.6, 144.0 to 144.1, 176.0 against 77.5, 143.3, 175.4), the uncut west-facing wall for a cap facing -X (43.5 to 43.8, 106.0 against 39.2, 100.6, 132.5; the 4.5 level gap is the view-dependent term), the
  sunlit slab top for the slab cap (55.9, 158.0, 124.0 against 55.4, 157.3, 123.3). Without a cap the same pixels read about (13, 67, 97): the interior of the cut solid, in its own shadow (the `no-caps` red).
- Real input only: file chooser for Restore, typed numbers, a real mouse drag on the face handle, a real mouse click for focus, real key presses for orbit and zoom. Nothing moves a camera or a section by script.

## Limits

- One authored synthetic design, one viewer (the Design workspace's 3D view, `Architect3D.tsx`). The plan trace (`SourceBuildingViewer.tsx`) and prepared reconstruction have no independent geometry to compare with,
  so they are covered only by the older package and the baseline re-run above (counts, pixel change, restore), not by this package's independent pixel reading. The authored design shown in Visualise
  (`SourceModelViewer.tsx`) was not exercised here.
- The authored model has no slab with a hole: a slab is one polygon (`slabs[].points`), so "a slab with a void" is tested as a concave slab with a notch open to its edge, plus the hole logic on a tube at node level.
- Open or non-manifold cuts are still left uncapped by design (the panel says so); not changed and not exercised on meshes that are open.
- Outline accuracy is the class map outside a 3 px band at each edge: about 80 mm at the whole-model view (38 px per metre) and about 26 mm at the close-up (115 px per metre). The viewer will not zoom closer than 4.6 m
  from its target, so the close-up is limited to that, and the close-up crops are enlargements of the real canvas pixels (nearest neighbour), not a finer render.
- Colour tolerance is 14 levels per channel for a single pixel and 8 for a mean; the reds show the real differences are 60 to 80 levels (no cap), 100 plus (magenta cap).
- Perspective camera only (that is what the viewer has); the pixel-to-world step is an independent textbook model, not an orthographic view.
- Desktop and tablet only. No native, hardware or Jev review claim.

## Self-walk

`browser/self-walk.mjs`, `evidence-self-walk.json`, both sizes, **12 of 12**:

- **Empty**: Design workspace with nothing drawn, box and plane switched on: 0 objects, 0 cap surfaces, no page error.
- **Duplicate**: the same plane typed again and its checkbox ticked again: 9 cap surfaces then 9, identical canvas hash.
- **Huge**: plane at 1,000,000,000 m keeping the lower side: all six objects drawn with the same wall, slab and door pixel counts as uncut (within 1 percent), no error; plane at -1,000,000,000 m: no wall, slab or door pixel, no error.
  A plane position of 10,000,000,000,000 (1e13) is an observation, below.
- **Reload**: after a cut at 1.0 m and a page reload, the design is back, the plane is on at 1 m, 9 cap surfaces and the canvas hash equals the one before the reload.
- Browser errors: none outside the deliberate 1e13 entry. Real pointer drag and keyboard operation are covered by the journey (stages B1 and C).

## Defects and observations (none fixed; they do not make the sentence false)

1. **Shadow of removed geometry (Architect3D and SourceModelViewer).** The section removes the walls but the sun still shades the ground and floor with their full-height shadow: in `runs/A4-section-fit-*.png` the walls are
   gone and a grey wall-shaped shadow remains on the ground, and in A1 the room floor is split into sunlit and shadowed areas by walls that are not drawn. Measured in the journey (`evidence-green.json`, observation
   `shadow-of-removed-geometry`): 2,272 ground samples at desktop (1,437 at tablet) that the cut design leaves in the sun are drawn at luminance 209.6 against 228.5 for sunlit ground. Cause: the clipped materials never set
   `clipShadows`. `src/studio/architect/Architect3D.tsx` line 497 (`material.clippingPlanes = clipping; material.needsUpdate = true;`) and `src/studio/SourceModelViewer.tsx` line 588 (`setPlanes`) do not;
   `src/studio/SourceBuildingViewer.tsx` line 483 already does (`base.clipShadows = true`). Throwaway experiment (`experiment-clip-shadows.json`, restored, `git diff -- src` empty): with `material.clipShadows = true`
   added on line 497 the same samples read 228.0, equal to sunlit ground (228.5). A fix is one line in each of the two files; those two files are named by 4 and 7 lines of the register, so editing them expires those rows until re-proved.
2. **Plane position past 1e12 throws.** Typing 10000000000000 into "Section plane position in m" raises an uncaught `Error: Invalid model section plane` from the field's change handler (`ModelSectionControls.tsx` line 25
   `updatePlane` calls `normaliseModelSection`, which throws at `modelSection.ts` line 45 for |offset| > 1e12). The field falls back to the previous value (`-1000000000` in the walk) and the canvas keeps the last valid cut; the page does
   not break. Box face fields are guarded (`updateFace` returns on an out-of-range value); the plane field is not.
3. **The lifecycle legend overlaps the 3D canvas** in the Design workspace: 18.1 percent of the 473 x 400 canvas at desktop, 22.8 percent of the 583 x 319 canvas at tablet (observation `legend-covers-canvas`). In the tablet
   captures the lower edge of the cut model sits behind the legend. The canvas pixels read by the journey are unaffected.
4. Nothing was wrong with the cap, the openings, the voids or the box move in the authored viewer. The only failures while I built the harness were my own: pixel-count thresholds too tight for the thin door members,
   the door-gap slits at the whole-model scale and the smaller tablet canvas, and a `moved` check that compared classes where a cap and the wall behind it share a class. I changed the harness, never the app.

## Proposed register wording

The whole acceptance sentence is demonstrated for closed solids in the authored Design viewer, at desktop 1280x800 and tablet 834x1112, with the limits above: clipping removes exactly what lies outside the plane or
box (0 stray wall or door pixels after every cut, 6 object ids unchanged); every cap fills its cut face in the colour of the same material and face direction left uncut and is absent over a door opening, a void aperture, the
room and a slab notch; the cut moves when the plane is retyped or a box face is dragged; each of five source breaks and two cap-builder breaks turns exactly its predicted checks red. Suggested row text: "Section box (six faces)
and an independent plane clip the authored model and cap closed solids; a cap is read against an independent ray-cast of the design at desktop and tablet: exact fill and colour, no cap over openings, voids or notches, cut moves with
the controls (proof/growth/2026-11-05-r03-section-caps/README.md; the plan trace and prepared reconstruction by proof/growth/2026-10-29-review3d-R-03/README.md). Remaining: open or non-manifold cuts are uncapped by design; clipped-away
walls still cast shadow in the Design 3D view and the Model viewer (clipShadows); a plane position above 1e12 throws in its field." Whether to tick the row is the chief's call; Jev review is pending and this is not approval.

Pin: Code commit `509caae6f6d1b775b28c5495512d56ca9d22d453`. Code: `src/studio/modelSection.ts`; `src/studio/ModelSectionControls.tsx`; `src/studio/architect/Architect3D.tsx`; `src/studio/orbitKeyboard.ts`; `src/studio/architect/lifecycleAppearance.ts`; `src/studio/architect/geometry.ts`; `src/studio/architect/model.ts`; `src/studio/architect/ArchitectWorkspace.tsx`. Re-proof: proof/growth/2026-11-05-r03-section-caps/README.md.
