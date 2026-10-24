# A multi-page PDF finds its plan sheet by itself

Not a register row. A defect fix on Daniel's priority (25 Oct 2026): PDF plans must produce the 3D model. It follows
`proof/growth/2026-10-25-plan-trace-locked-scale/` and `proof/growth/2026-10-25-plan-trace-always-ask/`.

## Cause

Found by the Chrome-walk chat on a 24-page residential plan set (not committed, not synthetic): the app asked for sheet 1, a cover sheet
with no scale, and showed "set the scale"; choosing sheet 6 or 9 by hand and pressing Regenerate built the model with no lock.
In `src/studio/LiveWireframeViewer.tsx` the first trace of a new PDF is meant to be an automatic discovery (no page asked, the tracer picks
the plan sheet), later traces ask for the chosen page. The code marked discovery as done at the START of the effect. The effect waits 250 ms
before it asks, and a dependency changing inside that window cleans it up first, so the discovery was used up without a request and the
next run asked for sheet 1.

## What changed

`src/studio/LiveWireframeViewer.tsx`: discovery is marked done only after its request has been answered (a model or a needs-scale answer)
and was not aborted (`markDiscovered`). Nothing else changed.

## Proof

- Browser, desktop 1280x800 and tablet 834x1112, real pointer events: `browser/discovery.json` and `runs/`. Fixture
  `fixture/Synthetic-Cover-Then-Plan.pdf` (made by `fixture/make-fixture.mjs`, synthetic): sheet 1 is a cover with no scale, sheet 2 is
  a wall plan with a printed "SCALE 1:100 @ A3". Nothing is locked. The first request is automatic discovery (no page), the tracer
  answers 200 and picks sheet 2 (8 wall runs, 3 openings, 12 objects, "automatically selected from 1 calibrated sheets"), the viewer
  heading reads "Plan sheet 2 of 2", zero console errors. Capture inspected: `runs/tablet-834x1112/01-cover-then-plan-builds.png`.
- Red run against a server without this change (`browser/discovery-red.json`): the first request is `{"page":1}` and the harness fails,
  exactly what the Chrome walk saw on the real plan set.
- Python check by hand: the tracer asked for page 1 of this fixture answers needs-scale; asked with no page it picks page 2.
- `npx tsc --noEmit` clean; full src suite 450 tests, 0 failures; the earlier plan-trace harnesses (locked scale, always ask) still pass.

## Limits

- No unit test: the behaviour is in a React effect's timing and is proved by the browser journey above, which fails without the change.
- It helps PDFs where some sheet has a scale the engine can verify or the person has locked. If no sheet has a scale the answer is still
  the "set the scale" guidance.
- Console errors from `/api/wall-framing` (HTTP 422) on the 24-page plan set, seen by the Chrome-walk chat, are a separate problem and
  not touched here.
- Daniel's own PDF was not used. No Jev review, no production or native claim.
