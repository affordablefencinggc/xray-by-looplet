# A sheet too heavy for one answer shows its longest shapes and says how many were left out

No register row is ticked by this package. The "2D source lines" view is how a person sees a whole sheet whatever the 3D trace makes of it, and it failed outright on a heavy sheet ("Result too large; choose a smaller region", shown to the person as a general failure): the outline of a page was sent whole, and over 12 MB the answer was refused. A site plan or CAD export with tens of thousands of shapes (most of them text outlines, hatching and symbols) therefore showed nothing, which is the case when someone wants to see the whole sheet.

## What changed

- **The outline is thinned to fit** (`thin_wireframe` in `engine/python/xray/assistant_geometry.py`): when the paths of a page would not fit 10 MB (`WIREFRAME_BUDGET`, under the 12 MB the server enforces), the shortest-reaching paths are left out until it fits. The longest are the building, the boundaries and the roads, so they are kept, in their drawing order. A path too big for what is left does not stop shorter ones that fit. A page whose outline fits is returned exactly as extracted, byte for byte (the existing test still compares it with the extractor's own answer). If not even one path fits, the old refusal is kept rather than an empty page being sent.
- **The page says what it did:** `pathCount` and `counts` describe what is sent, and a new `thinned` field gives the paths kept, the paths left out and how far the longest of the left-out ones reaches on the page. The browser's schema accepts it (strictly: no negative or infinite figures, no extra keys) and the view says: "This sheet has 61,008 drawing shapes, more than one answer can carry, so the 22,760 shortest are left out: none of them reaches further than 0.6 points on the page (text outlines, hatching and small symbols go first). The 38,248 longest are drawn."
- The status line's promise "the 2D source lines remain available" is true again for such a sheet.
- Code: `assistant_geometry.py`, `src/studio/liveWireframe.ts`, `src/studio/planTraceNotes.ts` (`thinnedOutlineNote`), `src/studio/LiveWireframeViewer.tsx`.

## Proof

- **Python:** `ThinnedWireframeTests` (7 new, in `test_assistant_geometry.py`): a sheet that fits is returned as extracted; the longest shapes are kept in their order, the answer fits the budget, the counts and the page's note are right, nothing longer than a kept shape was dropped; `inspect` thins a page too heavy and leaves a light one alone; a path too big does not stop shorter ones; a budget nothing fits is refused in the old words, not sent as an empty page; a curve counts by its extent; the budget is under the server's cap.
- **TypeScript:** `liveWireframe.test.ts` (a thinned page is accepted with its figures and refused with a negative, an infinite or an extra one; an outline that fitted says nothing), `planTraceNotes.test.ts` (the note's words, singular and plural, and the view's source pinned). `npx tsc --noEmit` clean.
- **Red runs:** the shortest kept instead of the longest, the drawing order lost, the count of what was extracted, the segment count of what was extracted, no note on the page, a too-big path stopping the rest, the rest of the answer not allowed for, an empty page sent when nothing fits, no thinning at all, a budget over the cap, the schema not knowing `thinned`, the note not worded for one shape: each fails 1 to 3 tests (the view's condition is a source pin the tests cannot catch, so the browser run does: below).
- **Browser** (the journey of `../../2026-10-26-plan-limits/browser/plan-limits.mjs`, changed to expect this and re-run: desktop 1280x800 and tablet 834x1112, 10 checks each pass, source commit e0e072d0, clean tree): the synthetic sheet of 61,008 shapes is refused as a plan in words as before, and its 2D source lines are now drawn: 38,248 paths of 61,008 are drawn, the note says 22,760 were left out and that none reaches further than 0.6 points, and the status says the 2D source lines remain available. Red runs: with the note switched off (`plan-limits-red-no-thinned-note.json`) the check fails with 38,249 path elements drawn and no note; with the thinning switched off (`plan-limits-red-no-thinning.json`) it fails with 1.
- **Times:** the answer for the 61,008-shape sheet takes 2.6 s and is 10.5 MB (direct call to the bridge), against a refusal before.
- All 6 captures of that journey were opened and read (`../../2026-10-26-plan-limits/runs/`): the refusal with the thinned outline drawn under it, the four-sheet set whose outline error line is gone, and page 3 read alone, at both sizes.

## Self-walk (edge cases tried)

- A sheet that fits (the existing fixture and the owner's plan sheets, unchanged); a sheet over the budget (61,008 shapes); a tiny budget; a budget nothing fits; a path larger than the room left.
- Not tried: a real heavy CAD export (only the synthetic sheet; every shape of it reaches 0.6 points, so which of them are kept is by drawing order, not by reach); the 2D view of a thinned sheet next to the "Compare original" overlay; a thinned sheet with the person's scale lock.

## Limits

- Left-out shapes are not drawn and not counted anywhere but in the note; a thinned outline is a view, not the sheet. Text is never drawn (as before).
- The cut is by reach, not by importance: a long hatching line outranks a short wall piece. The note says so in words ("text outlines, hatching and small symbols go first") and gives the reach of the longest shape left out.
- No Jev review, and no production, native or hardware claim.
