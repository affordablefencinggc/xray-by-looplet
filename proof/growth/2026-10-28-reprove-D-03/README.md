# D-03 re-proof, 2026-10-28 (w-reprove)

Row: **D-03 Add and duplicate drawing sheets** - New sheet receives an
independent identity and layout.

Why: the ticked row named no code commit (`no-pin`). Daniel's decision of
2026-10-28: re-run on current code and pin, or send back to partial.

Result: **PASS**.

## What was run

- Code commit `6bdf2f330` (integration tip), clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned`; no
  product code changed. Own vite dev server on 127.0.0.1:8137.
- Harness: `browser/d03-add-duplicate.mjs`, a copy of
  `proof/growth/2026-10-22-d03-add-duplicate-sheets/browser/d03-add-duplicate.mjs`
  with only its output folder changed. Assertions unchanged.
- Command: `node proof/growth/2026-10-28-reprove-D-03/browser/d03-add-duplicate.mjs http://127.0.0.1:8137/`
  exit 0 at 2026-10-28 14:04 (also passed at c4aec021, 06:33); log ends
  "D-03 acceptance passed at desktop-1280x800 and tablet-834x1112."
- Installed Chrome headless, fresh profile per run, 1280x800 and 834x1112,
  Playwright clicks and keyboard input.

## Results (both sizes)

- Add drawing sheet: a fresh design held only the implicit legacy sheet
  (nothing stored); after Add, the stored set has 2 sheets: A-101 (legacy)
  and "Drawing sheet 2" S-002 with a new sheet id and a new viewport id;
  status "Drawing sheet added and saved."
- Duplicate sheet: "Drawing sheet 2 copy", S-003, new sheet id, every
  viewport on a new id, viewport geometry identical to the source (asserted
  with ids stripped); sheet numbers unique (3 of 3); status "Independent copy
  saved with new sheet and viewport identities."
- Editing the copy (name "Copy edited", A1, 1:100) left the source sheet
  byte-identical in storage (A3, 1:50, "Drawing sheet 2").
- After a reload the stored set is identical and the selector lists
  "A-101 - A-101", "S-002 - Drawing sheet 2", "S-003 - Copy edited".
- Zero browser errors.

## Captures (all 10 opened and inspected)

`runs/<size>/01-before.png` (A-101, "1 active - 0 archived - 1/200 sheets"),
`02-added.png` (S-002, 2/200), `03-duplicated.png` (S-003 Drawing sheet 2
copy, 3/200, status line), `04-copy-edited.png` (S-003 Copy edited),
`05-after-reload.png` (S-003 Copy edited, 3 active).

## Code the behaviour depends on

`src/studio/architect/authoredSheetSet.ts`; `src/studio/architect/ArchitectSheets.tsx`;
`src/studio/architect/authoredSheetSet.test.ts` (the row's own list).

## Proposed register text (append to the D-03 row)

Code commit `6bdf2f33`. Code: `src/studio/architect/authoredSheetSet.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/authoredSheetSet.test.ts`. Re-proof: `proof/growth/2026-10-28-reprove-D-03/README.md`.

## Limits

Identity read from the stored design. `ArchitectSheets.tsx` is currently
claimed by w-editor (D-12 fixes); its merge will expire this row. Headless
Chrome. No production, native, hardware or customer-data claim. Jev review
pending; not an approval.
