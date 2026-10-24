# What the person is told when wall framing cannot run

Not a register row. Defects found by the Chrome-walk chat on a 24-page residential plan set (not synthetic, not committed); its notes are
`proof/growth/2026-10-24-chrome-checklist/wall-framing-422.md` and the re-walk 8 addendum.

## Cause

- Sheet 16 of that plan set has 722 wall runs, over the 500 one framing request can carry. The browser's own request check refused it and the
  screen showed raw schema text ("Those inputs cannot be used: Too big: expected array to have <=500 items..", with a doubled full stop)
  and a Retry button that can never help.
- When no wall could be framed the message was only "No wall in this trace could be framed." with no reason.
- The notes saying a wall was framed without its junctions or openings (`FramingOutcome.notes`) were built but never shown anywhere.

## What changed

- `src/studio/traceFraming.ts`: `FramingTooLarge` and `assertWithinFramingLimit` refuse an over-limit sheet before anything is sent, in plain words
  (how many walls, the limit, that the 3D plan model is not affected, what to do). When no wall can be framed the message now carries the first
  reasons (and how many more); a wall the engine refused now says the engine's reason.
- `src/studio/LiveWireframeViewer.tsx`: no Retry for an over-limit sheet (the framing button reads "Sheet too large to frame" and is
  disabled); the doubled full stop is gone; the framing notes are listed under the framing summary ("Framing notes (N): some walls were framed
  differently from the drawing or not at all").

## Proof

- `tests/ts-framing-tests.log`: new unit tests (the over-limit refusal is plain words and sent before any request; a refusal's reason reaches
  the message). With the change removed the second fails; the first cannot import. `npx tsc --noEmit` clean; full src suite 450 tests, 0 failures.
- Browser, desktop 1280x800 and tablet 834x1112, real pointer events: `browser/framing-messages.json` and `runs/`. Synthetic fixtures made by
  `fixture/make-fixture.mjs` (600 short wall bands plus a printed 1:100 scale) and the always-ask printed-scale fixture. A: the message reads
  "This sheet has 600 wall runs of one stud size and wall framing handles at most 500 at a time ... The 3D plan model is not affected ...",
  no Retry, the button is disabled, the 3D model shows (`runs/desktop-1280x800/01-over-the-wall-limit.png`, inspected). B: "No wall in this
  trace could be framed. Wall wall-h-1 was not framed: 212 mm thick: thicker than a framed wall ..." with no doubled full stop.
- Red run against a server without the change (`browser/framing-messages-red.json`): the old text "Those inputs cannot be used: Too big: expected
  array to have <=500 items.." with a Retry.

## Limits

- The list of framing notes is not proved in a browser: it needs a sheet where a wall is framed without its junctions or openings, and none of the
  synthetic fixtures does that. It is plain markup over data the unit tests already cover; a real plan set shows it.
- An over-limit sheet is still not framed; the choice was to say so, not to split it into several requests. Splitting is possible (walls are framed
  independently and results are merged) but would make very large sheets heavy.
- Designed refusals (a junction on an opening's studs, an opening that does not fit) still travel as HTTP 422 and show as red console errors.
- No Jev review, no production or native claim.

## Follow-up, 25 Oct 2026 (re-walk 9 by the Chrome-walk chat)

- The over-limit alert said 536 walls while the plan line said 722, with no explanation. It now says "This sheet has 722 wall runs. Wall framing handles at most 500 walls of one stud size at a time and the largest group here has 536, so it was not framed ...". When the sheet has one group the older wording is kept.
- "No wall could be framed" still offered a Retry that cannot help. It is now a final answer like the over-limit one: no Retry, and the framing button reads "No wall could be framed" and is disabled (`NothingFramed`). The browser journey asserts both; the red run against the earlier build fails on the Retry.
- Not changed: the framing notes name walls and openings by internal ids (wall-h-25, opening-5, "+ 3 more") that a person cannot find on the drawing, and are plain unstyled lines. That needs the traced parts to carry a human label; it is a separate piece of work.
