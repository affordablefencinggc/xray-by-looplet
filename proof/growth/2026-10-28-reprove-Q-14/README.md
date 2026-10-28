# Q-14 re-proof, 2026-10-28 (w-reprove)

Row: **Q-14 Honest capability states** - Planned, partial, failed and
verified remain visibly distinct.

Why: the ticked row named no code commit (`no-pin`). Daniel's decision of
2026-10-28: re-run on current code and pin, or send back to partial.

Result: **PASS**.

## What was run

- Code commit `6bdf2f330` (integration tip); the run was made at branch
  commit 50193cf4, which differs only by proof files. The generated report
  `public/industry-coverage/` is the one at that commit (the chief's register
  pins from today are not in this clone). Own vite dev server on 127.0.0.1:8137.
- Harness: `browser/final-state.mjs`, a copy of
  `proof/growth/2026-10-21-q14-honest-capability-states/browser/final-state.mjs`.
  It reads the expected counts from `public/industry-coverage/catalogue.json`
  and drives the generated report with real clicks.
- HARNESS FIXES: (1) the representative partial row was Q-01, which is now
  verified; it is Q-02 (partial). (2) The closing console line printed a fixed
  "15 verified / 93 partial"; it now prints the computed counts. Assertions
  otherwise unchanged.
- Command: `node proof/growth/2026-10-28-reprove-Q-14/browser/final-state.mjs http://127.0.0.1:8137/`
  exit 0 at 2026-10-28 14:46; log ends "Q-14 final PASS: 55 verified / 111
  partial; Q-14 checked and verified at both viewports"; evidence
  `browser/final-state.json` (zero browser errors).

## Results (both sizes)

- The state guide shows 8 cards: 55 Verified, 111 Partial, 1 Planned,
  188 Gap, 19 Dependency-blocked, 1 Failed, 0 In progress, 0 Not assessed.
  Hand check: 55 + 111 + 1 + 188 + 19 + 1 + 0 + 0 = 375, the register size.
- Filtering each required state shows exactly that many rows, each carrying
  that state: planned 1 (Q-05, with its named plan, unchecked), partial 111
  (Q-02, unchecked), failed 1 (Q-13, unchecked), verified 55 (Q-14, checked).
- The four required states have four different card colour pairs and four
  different descriptions; row badges carry the state names (planned
  rgb(238,241,227) / rgb(174,189,119), partial rgb(255,243,215) /
  rgb(216,187,117), failed rgb(247,230,228) / rgb(217,165,160), verified
  rgb(231,241,233)).

## Captures (all 4 opened and inspected)

`runs/final-<size>/01-state-guide.png` (the eight cards with the counts
above) and `02-q14-verified.png` (Verified (55) filter; Q-03 and Q-14 rows
checked with the verified badge).

## Code the behaviour depends on

`planning/professional-coverage/assessment.mjs`;
`planning/professional-coverage/generate.mjs` (the row's own list).

## Proposed register text (append to the Q-14 row)

Code commit `6bdf2f33`. Code: `planning/professional-coverage/assessment.mjs`; `planning/professional-coverage/generate.mjs`. Re-proof: `proof/growth/2026-10-28-reprove-Q-14/README.md`.

## Limits

The counts are those of the register at 6bdf2f33; they move with every row
change, which the harness reads rather than hard-codes. Headless Chrome. Jev
review pending; not an approval.
