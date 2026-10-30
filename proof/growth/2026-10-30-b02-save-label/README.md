# B-02 saveStateOf says what the header says for two or more module records (w-lifecycle, 2026-10-30)

Row: **B-02 Automatic save feedback** (partial). The wave 23 note on the row: "saveStateOf's two-module label differs from the
header's until ownerJourney.test.ts (w-lifecycle's) is updated."

## What was wrong (measured)

`saveStateOf` (`src/studio/projectIdentity.ts`) still listed every module that did not save ("Not saved: needs attention (the bill of
materials, the design)"), while the header chip (`src/studio/saveChip.ts`, w-field, wave 23) replaced that label with a count ("Not
saved: 2 parts need attention") to keep one row. The screen was right; the function the chip is built on said something else, and
`ownerJourney.test.ts` asserted the old wording.

## What changed

- `saveStateOf` names the one module when one did not save ("Not saved: needs attention (the design)", as before) and counts them when
  more did ("Not saved: 2 parts need attention", "Not saved: 3 parts need attention"); every name and sentence stays in the hover
  text (title), with "were not" for a plural name such as the fencing recipes.
- `src/studio/ownerJourney.test.ts`: the B-02 test expects the count for two and three modules and the full hover text.
- Code commit `ca3ee455`. Test first: red with the listed label, green, red again with the old line put back. ownerJourney.test.ts and
  saveChip.test.ts: 20 of 20 pass.

## Evidence

Unit tests only. The screen does not change: the header already showed the count since wave 23, and `headerSaveState` now gets the
same label from `saveStateOf` that it used to compute itself. The browser proof of the header wording is w-field's
`proof/growth/2026-10-30-save-chip-observations/README.md`; it was not re-run here because no file it exercises changed in what it
shows. `src/studio/saveChip.ts` line 30 (its own count) is now redundant but harmless; it is w-field's file and was left as it is.

## Limits

No browser run in this package (see above). As in the row: the status is per window; no production or native build. Jev review
pending; not an approval.

## Proposed register wording

B-02: stays partial. Replace "saveStateOf's two-module label differs from the header's until ownerJourney.test.ts (w-lifecycle's) is
updated." with "saveStateOf gives the header's wording for two or more module records ('Not saved: 2 parts need attention'; one is still
named) (w-lifecycle, code commit `ca3ee455`, `proof/growth/2026-10-30-b02-save-label/README.md`)."
