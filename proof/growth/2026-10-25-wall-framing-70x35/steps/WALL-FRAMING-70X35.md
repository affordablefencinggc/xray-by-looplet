# A 70x35 wall with an opening is framed instead of crashing

Not a register row. A defect found by the Chrome-walk chat while diagnosing repeated HTTP 422 errors on a 24-page plan set; its diagnosis is
`proof/growth/2026-10-24-chrome-checklist/wall-framing-422.md`.

## Cause

`engine/python/xray/wall_framing_protocol.py` `_rows_for_wall` looks up the wall's stud row under the name for the REQUESTED stud size
(`wall studs 70x35`). `expand_wall` in `engine/python/xray/assemblies.py` names its recipe rows for the default size
(`wall studs 90x45`), so for any wall with an opening in a 70x35 request the lookup raised `KeyError: 'wall studs 70x35'`. The command
line turned that into "Wall framing failed (KeyError); nothing was calculated.", the server turned it into HTTP 422, and the browser
(`src/studio/traceFraming.ts` `framedBatch`) treated it like a framing-rule refusal: it framed the wall again without its openings and
showed a warning blaming the drawing. 8 of 64 framing requests on one plan page.

## What changed

`engine/python/xray/wall_framing_protocol.py` only: when the requested size is not the default, the recipe rows that carry a size in their
name are renamed to the requested size before they are looked up. No quantity, spacing, rounding or rule changed, and `assemblies.py` (the
shared recipe) was not touched.

## Proof

- `tests/red-without-the-fix.log`: the new test `test_a_70x35_wall_with_an_opening_is_framed_and_its_rows_are_named_for_70x35` fails on the old
  code with the KeyError; `tests/wall-framing-geometry.log`: 12 tests pass with the fix.
- `tests/python-all-tests.log`: the whole Python suite, 359 passed, 1 skipped. `npx tsc --noEmit` clean; full src suite 450 tests, 0 failures;
  `proof:expiry` clean.
- By hand before the fix: a 6 m wall, door opening, 70x35, frame depth 0.12 m raised the KeyError; the same wall at 90x45 and 0.14 m framed.
  After the fix both frame, and the 70x35 rows are named for 70x35 with no 90x45 name left.

## Limits

- Not re-walked in the browser: the plan sets that triggered it are not synthetic and cannot be committed. A browser re-walk needs a traced
  plan whose walls take the 70x35 batch.
- The junction and opening-does-not-fit refusals are designed (the drawing really puts studs where they cannot go). They still travel as
  HTTP 422 and show as red console errors; that is not changed here.
- A sheet with more than 500 wall runs is still over the framing limit.
- No Jev review, no production or native claim.
