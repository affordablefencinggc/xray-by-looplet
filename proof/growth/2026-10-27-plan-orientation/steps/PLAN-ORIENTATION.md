# The 3D view of a traced plan is the plan, not a mirror of it, and no roof slope draws black

No register row is ticked by this package. Found while chasing a black roof in a heavy-sheet capture: the black roof was not the sheet's fault (it drew black with 0 busy shapes too), and looking for why showed a larger fault under it. The 3D model of a traced plan was a top-to-bottom mirror image of the drawing. On a synthetic house with its door gap in the top wall at the left, the 3D Plan view put that gap at the foot of the view; the 2D source lines of the same sheet (which are the page as drawn) put it at the top. Both were measured, not judged by eye. The same fault applied to every model built from a plan so far, the framing views included, because they all go through one mapping.

## Cause

- The tracer's page points run right (x) and DOWN the sheet (z). The viewer's plan runs right and UP (north). `sourceBuildingToPresentationModel` (`src/studio/planTrace.ts`) copied page z straight into the viewer's y, so page down became screen up in the Plan view. Swapping two axes is a reflection, so the model was a mirror image, not a turned one. A mirror of a house looks plausible, which is why nobody saw it.
- The old code reversed every triangle's winding to go with the reflection. That kept the tracer's boxes facing the way the viewer expected, but the tracer winds its roof slopes opposite ways (the two long slopes of a hip roof and its two ends are written the other way round from each other), so some slopes had normals pointing down. The viewer's material is double sided and three.js is supposed to flip the normal on the back of a face, but in this headless browser a slope wound the wrong way still drew almost black (7117 near-black pixels in one capture). Why that flip does not rescue it was not found; the fix does not depend on it.

## What changed (`src/studio/planTrace.ts`)

- Page down is plan south: positions become (x, 0 - z, y), boxes become [x0, 0 - z1, y0, x1, 0 - z0, y1] and the bounds follow. That is a rotation of the tracer's axes, not a reflection, so the 3D Plan view now matches the drawing (north at the top of the view like the top of the page).
- `windOutward` winds each triangle away from its part: a box from its own centre, a roof from a point well below it (a roof is open underneath, so its own centre lies above or in its slopes; a roof of one plane has its centre in its plane and would be undecided). A triangle with no area keeps its order. This replaces the blanket reversal, so it does not matter which way the tracer wrote a face.
- Nothing in the engine changed; the scene the tracer writes is byte for byte what it was.

## Proof

- **TypeScript:** `planTrace.test.ts` (14 tests; 4 new): page down is plan south on a two-wall scene (box, bounds and mesh positions, and x not turned); every box is wound away from its centre (12 of 12 triangles) and every roof triangle away from below, the four triangles of the two long slopes facing up, on a hip roof written with its slopes wound both ways; a roof of one plane wound downward comes out facing up; `windOutward` on its own (turns an inward face, leaves an outward one, keeps a face with no area). The old first test's expected box and bounds were changed to the new axes. Source tests 4374 (4373 pass, 0 fail, 1 skipped), `npx tsc --noEmit` clean, `npm run build` ok, planning suites 34/34, Python modules xray.test_plan_trace, test_plan_trace_protocol and test_assistant_geometry 227 OK (untouched; run to show nothing moved).
- **Red runs (unit):** 6 rules undone alone, see `red-runs.txt`: the old mirror in the mesh, box and bounds together (2 fail); the bounds alone (2); no part wound (1); a roof judged from its own centre (1; this one first failed 0 tests, which showed the roof tests were too easy, so the one-plane roof test was added); a triangle turned the wrong way (2); a face with no area turned (1).
- **Browser:** `browser/orientation.mjs`, desktop 1280x800 and tablet 834x1112, headless, fresh profile per size, the pointer-lock guard in boot(); 5 checks at each size pass. The synthetic house is opened, the 2D source lines are captured, then in Interactive 3D the walls and roof are hidden and the Plan view is read from the canvas pixels: three opening clusters are found, the one in the top wall (a long thin shape) is at the top and left of the one in the bottom wall (desktop: centre x 569 against 646, 150 px apart; tablet: 320 against 425, 208 px apart), the inner wall's opening runs up and down between them. The third sheet of a three-storey set (the case that drew black) has 0 near-black pixels at both sizes. Evidence `browser/orientation.json` (source commit fecff7d8, clean tree).
- **Browser red runs:** the old mirror (`browser/orientation-red-mirror.json`): the top opening is at x 646 and the bottom one at 569, the wrong way round, so the check fails. No winding (`browser/orientation-red-no-winding.json`): 7117 near-black pixels in a 1278x480 canvas, so the roof check fails.
- All 8 captures were opened and read (`runs/`): the 2D lines show the door swing at the top left and the bottom gap right of centre; the 3D plan views show the same; the roof is lit on both slopes in the framing view at both sizes. At tablet height the bottom edge of the canvas is partly under the Live assistant bar (not from this change).
- **The owner's real plan, checked locally and not committed:** the 3D Plan view of sheet 6 puts the upper-left block at the upper left and the long body with the alfresco at the lower right, as the 2D lines do; the counts on the sheet are as before (27 wall runs, 14 openings: 5 doors, 8 windows, 1 not classified; 58 objects; 611 framing parts, 7 framing notes).

## Self-walk (edge cases tried)

- A house with door gaps on all three openings (the pixel check), a three-storey set on its third sheet, a roof of one plane, a face with no area, an empty index list.
- Not tried: a hip roof with its ridge at the other orientation (the engine draws the depth-wise and width-wise forms with the same code), a CAD "Source-linked components" model (its mapping was not touched and its orientation was not looked at), a model after Record camera on the Render page (see Limits).

## Limits

- **Cameras recorded before this change** (Record camera on the Render page) were recorded against the mirrored model; restoring one now points at the other side of the building. Nothing was done about that.
- The Isometric view now looks at the building from the foot-right of the drawing (south-east); it looked from the top-right of the drawing before, because of the mirror. The first view of a plan therefore changes.
- The scene the tracer writes still has boxes wound inward and roof slopes wound both ways; the viewer mapping fixes that for the viewer. Other readers of that scene (an export, for example) were not looked at.
- The unexplained part: three.js should have lit the back of a double-sided face. If it does on a real graphics card, the black roof was a headless-browser symptom and the mirror is the real fix; either way the model is now wound outward.
- No Jev review, and no production, native or hardware claim.
