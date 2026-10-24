# Plan trace 3D view: show or hide walls, openings and roof

Follow-up to `proof/growth/2026-10-25-r05-polish/` (its Limits section): openings in the plan-trace 3D model could not be picked by clicking the canvas, because the roof covers the whole footprint from the usual viewpoint. The Chrome-walk chat clicked 870 times and never hit an opening.

## What changed

- `src/studio/planTraceVisibility.ts` (new, with `planTraceVisibility.test.ts`): which kinds of object are drawn. `traceKinds` lists the kinds present in a stable order (walls, openings, roof, anything else after), `traceKindLabel` gives each a plain label, `toggleHiddenKind` flips one kind without changing the set it was given, and `visibleIdentities` returns the objects left once the hidden kinds (and any list the caller already gave) are taken out.
- `src/studio/SourceModelViewer.tsx`: in a plan-trace model the header shows a "Show" group of toggle buttons, one per kind present (Walls, Openings, Roof; `aria-pressed` says which are on). The hidden set clears when a different model is shown. A hidden kind is left out of the drawn model, so a click can no longer land on it.

## Proof

- Browser, desktop 1280x800 and tablet 834x1112, a synthetic plan with a printed scale, real clicks on the 3D canvas: `browser/trace-visibility.mjs`, evidence in `browser/trace-visibility.json`, captures in `runs/`.
  1. The three toggles are offered, in the order Walls, Openings, Roof.
  2. Hiding the roof takes it out of the parts line ("roof 1" gone) and the Roof button reads not pressed.
  3. With the roof hidden a grid of clicks over the model picks a wall (after 486 clicks on desktop, 577 on tablet; it was a wall, not an opening, in both), and no click lands on the roof.
  4. With walls and roof both hidden, a scan of clicks picks an opening (after 876 clicks on desktop, 913 on tablet). This is the case that could not be done before.
  5. Showing the roof again counts it again. No page errors.
  Captures inspected: `runs/desktop-1280x800/01-roof-hidden.png` (walls and openings drawn, one wall picked) and `runs/desktop-1280x800/02-only-openings.png` (three openings only, one picked).
- Unit tests: four, all in the src manifest; full src suite 450 tests, 0 failures. `npx tsc --noEmit` clean.
- Red run against a build without the change (`browser/trace-visibility-red.json`): the view offers no toggles, so the journey stops at the first check.
- The earlier Visualise journeys still pass at both sizes against this build: Show on the plan, its polish, the wheel guard, scroll reach and canvas room.

## Limits

- The red run proves the toggles are absent without the change. It does not re-measure "clicks never pick an opening with the roof on"; that figure (870 clicks) is the Chrome-walk chat's, from `proof/growth/2026-10-24-chrome-checklist/`.
- These are kind toggles (walls, openings, roof). They are not discipline, phase or layer visibility, so R-04 stays partial.
- The toggles show only in a plan-trace model, not in the source-linked components view or the Design model.
- No Jev review, no production or native claim.
