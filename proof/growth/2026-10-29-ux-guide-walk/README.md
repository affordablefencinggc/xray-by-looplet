# K-13: a new user completes a fixture job from what the screen says (w-services, 2026-10-29)

Branch `feature/ux-guide-walk`, from wave base b8bb1d4e9.
- Code commit: b08038db0.
- Proof commits: 26ca9c1df, 5540e4014, e3ffe4e5e.
- Re-proofs of the rows the code change expires: bebf00a0d.

## The test, and what it found

`browser/guide-walk.mjs` plays a newcomer. Before every action, the words telling them to do it must be on screen at that
moment, in one of these places:
- the getting-started guide
- the "What next" card
- a notice on the screen in use

The control it then uses must be one those words name. Each step's evidence records the sentence it found. A missing
sentence fails the run at that step and names it as a hidden step.

The job is synthetic and starts from an empty project:
1. Open the two-sheet synthetic PDF.
2. Set the scale on its labelled 4 m line.
3. Measure that line as a run.
4. Add a takeoff item "Boundary fence" and assign the run to it.
5. Price it at a typed 45 AUD per metre, starting from the takeoff.
6. Look at Checks.
7. Download the draft quote PDF.

The walker reads the PDF back with pdfjs-dist. It must show "Boundary fence 4 m 45.00 AUD 180.00".

A survey run on the base (`--survey`, which records missing steps and carries on) found three hidden steps:
1. Once the scale was locked, the Measure screen said nothing more. Nothing named choosing Run, clicking the points,
   or Finish trace / Enter.
2. Once the run was measured and named, nothing said where pricing is. The six-step guide that said "Estimate >
   Costs & pricing" disappears once a drawing is in.
3. The "What next" card that replaces the guide after import lists three of its steps. It dropped "Check and export".
   The guide's own last step said "Checks lists what is still open before you export" without saying where anything
   is exported. Checks > Review issues has no export, and Evidence & exports only lists files.

## Fix (no new modes or panels)

- `src/studio/measureNotice.ts`: the one notice above the plan on Measure now carries each stage once the scale is
  locked:
  - "Scale locked: measure" names Run, clicking each point, and Finish trace or Enter.
  - "Name it and assign it" names Takeoff items and the Item column.
  - "Measured. Next: price it" names Estimate > Costs & pricing, Start from the takeoff, and that the draft quote PDF
    is made there.
  The scale and lineage notices still come first. `Studio.tsx` passes the count of measurements and of assigned
  ones; this is a one-line change.
- `src/studio/nextSteps.ts`: the "What next" card gains a fourth step, "Check and export". It goes to Checks and says
  the draft quote PDF is made in Estimate > Costs & pricing.
- `src/studio/gettingStartedSteps.ts`: the guide's "Check and export" step now says where each export is. The draft
  quote PDF is in Estimate > Costs & pricing, and the takeoff CSVs are in Takeoff > Measure.

## Tests

New tests are added to suites that are already registered: `measureFirstScreen.test.ts` (2), `gettingStarted.test.ts`
(2), and `ownerJourney.test.ts` (one expectation updated from three next steps to four).

- Red before the code: `tests/red-before-code.log`.
- Break A, `tests/red-break-notice.log`: the notice says nothing after the lock.
- Break B, `tests/red-break-next-steps.log`: the card drops Check and export. Three tests go red.

Gates, `tests/gates.log`, at bebf00a0d:
- run-src-tests: 5053 tests, 5052 pass, 0 fail, 1 skipped
- tsc: clean
- build: passes
- planning suites: 34 of 34 pass

## Browser runs

All runs used headless installed Chrome at 1280x800 and 834x1112 with a fresh profile, the real file chooser, real
mouse picks and real clicks and typing.

- **Green**: `browser/guide-walk.json`, re-run at 5540e4014 with no source changes in the tree. Result PASS, both
  sizes completed, no browser errors. 13 captures per size are in `runs/`, plus each downloaded `draft-quote.pdf`. I
  read every capture. The re-run's captures are byte-identical to the first green run's, except tablet 09, which
  differs only in the saved-at clock time; I read that one again.
- **Red, break A** (`browser/guide-walk-red-no-notice.json`, `runs-red-no-notice/`): RED-AS-EXPECTED. Both sizes stop
  with 'hidden step "measure"'.
- **Red, break B** (`browser/guide-walk-red-no-check-step.json`, `runs-red-no-check-step/`): RED-AS-EXPECTED. Both
  sizes stop with 'hidden step "what-next-check"'.

## Limits, disclosed

- After pricing, nothing on Estimate points on to Checks. The price book panel (`PriceBookPanel.tsx`) belongs to
  w-pricing and I did not touch it. The walker goes back to the Drawings tab, where it began, to read the What next
  card. That return is the one move made from memory of the card rather than from a line on the current screen.
- The walker assigns the run with Playwright `selectOption` on the Item column and sets the tax answer the same way.
  Those are native select changes, not pointer clicks on an option.
- Checks still shows "2 blockers" (run specification, run approval) when the draft quote is downloaded. The draft
  quote does not depend on them. Clearing them is not part of this job.
- One fixture job, one drawing, one run, a typed rate. Areas, gates, price sheets, the issued (sealed) quote and the
  3D step are not walked.
- The walker scrolls the panels that hold each instruction, never the page itself. A person on a wheel or touch
  screen scrolls the same panels.

## Seen in passing (other lanes)

- The draft quote PDF's basis line says "All quantities entered by the estimator." That is wrong for this line: it
  came from the takeoff item, and the worksheet itself says "Quantity from the takeoff item Boundary fence; it still
  matches". This is w-pricing's file.
- T-09 tablet: about half the attempts log `net::ERR_FILE_NOT_FOUND`. See `../2026-10-29-ux-reprove3-T-09/README.md`.

## Re-proof of rows this change expires

`Studio.tsx` changed, so T-01, T-09 and D-02 were re-run with their harnesses unchanged. All PASS at both sizes:
- `proof/growth/2026-10-29-ux-reprove3-T-01`
- `proof/growth/2026-10-29-ux-reprove3-T-09`
- `proof/growth/2026-10-29-ux-reprove3-D-02`

## Proposed register wording (K-13)

partial. A newcomer can complete a fixture job from what the screen says. The job runs from an empty project through
open drawing, set scale, measure a run, name and assign a takeoff item, price it at a typed rate, Checks, and a
downloaded draft quote PDF that reads back "Boundary fence 4 m 45.00 AUD 180.00". Before every action, the instruction
for it is rendered on screen and names the control used. A survey on the base found three hidden steps:
- nothing after the scale lock
- nothing pointing to pricing
- Check and export missing after import, with no word on where exports are
The Measure notice now carries each stage, the What next card keeps the guide's order through Check and export, and
the guide names where the quote and takeoff CSVs are exported.
Proof is `proof/growth/2026-10-29-ux-guide-walk`: unit tests red before code and under two breaks; a headless Chrome
walk at 1280x800 and 834x1112, green plus two expected-red runs.
Remaining:
- no line on Estimate points on to Checks (w-pricing's panel)
- one fixture job only: no areas, gates, price sheets, sealed quote or 3D step
- no shared knowledge library or training material
- not tried with a real new user
