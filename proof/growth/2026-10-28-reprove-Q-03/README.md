# Q-03 re-proof, 2026-10-28 (w-reprove)

Row: **Q-03 Screenshot and code-diff proof** - Completed UI row has inspected
PNG plus matching source diff.

Why: the ticked row named no code commit (`no-pin`). Daniel's decision of
2026-10-28: re-run on current code and pin, or send back to partial.

Result: **PASS** for the stated acceptance and a current example; the row's
own boundary (no automated validator that matches a screenshot to its diff)
still stands.

## What was checked

The row's example is the D-09 register row. D-09 was re-proved today
(`proof/growth/2026-10-28-reprove-D-09/README.md`), which gives a current
example on code `6bdf2f33`:

- Source diff: commit `56300c7d1` (2026-10-18, "az-audit-drawing-register")
  adds the revision status to `src/studio/SourceDrawingRegister.tsx`; its
  463-line diff is in history, and the line
  `if (status === "superseded") return "Superseded";` is in the current file.
- Inspected PNGs: the 10 D-09 re-proof captures (desktop 1280x800 and tablet
  834x1112) are tracked and were opened and inspected; capture
  `02-p1-superseded-p2-current.png` shows that line's output, the
  "Superseded" badge on issue P1 beside "Current" on P2.
- The D-09 re-proof README names the code file and states that every capture
  was opened.
- The 10-18 example screenshot `az-d09-build-final-r2-20261018.png` is still
  tracked; opened today, it shows D-09 checked and verified in the A-Z report.

Command: `node proof/growth/2026-10-28-reprove-Q-03/check-example.mjs`, exit 0
at 2026-10-28 14:44 at commit e60c8ef0 (proof-only difference from
6bdf2f33); output `check-example.log` (commit, line counts, each capture's
size and sha256).

## Code the behaviour depends on

`src/studio/SourceDrawingRegister.tsx` (the example's code).

## Proposed register text (append to the Q-03 row)

Code commit `6bdf2f33`. Code: `src/studio/SourceDrawingRegister.tsx`. Re-proof: `proof/growth/2026-10-28-reprove-Q-03/README.md`.

## Limits

This is a process row: the check confirms one current example, it does not
validate every completed row, and nothing mechanically compares a screenshot
to its diff. Jev review pending; not an approval.
