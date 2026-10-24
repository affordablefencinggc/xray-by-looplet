# N-01 slice: import drawing and schedule circuit mentions from a plain CSV

Requirement: **N-01 Single-line and circuit diagrams** - Circuit identity is consistent across drawings and schedules. The register said the drawings and schedules are typed lists. This slice imports the mentions on the shared reader. The row stays partial and unticked.

## What it does

Under the mention list there is an Import circuit mentions from a CSV box (paste or file upload). Columns: document, circuit, board. One row is one mention: this drawing or schedule names this circuit on this board. Each becomes a mention with a source reference naming the file and the line (a mention row now has an optional Mention source reference field, shown and saved with the draft; it does not change how a mention is judged). The circuits and the drawings and schedules themselves, with their kind and revision, stay typed.

- Every problem is a sentence naming its line: a blank document, circuit or board (not guessed), a row with the wrong number of fields, a missing, repeated or unrecognised column (no alias), an unclosed quote, a file over 400,000 characters, a list over 10,000 mentions.
- All or nothing; the same file again is refused rather than doubled.
- Nothing is judged at import: the circuit identity check judges imported mentions exactly as typed ones (a unit test shows the whole identity result is identical).

## Evidence

Code commit `ea3712e675e90ee3cd63dca83770b8b09a65058a`: `src/studio/industries/electrical/mentionImport.ts`, the optional source reference on a mention in `electricalForm.ts`, and the box added to `ElectricalDraftPanel.tsx`; unit tests `mentionImport.test.ts` (4). Browser (`browser/n01-mentions-import.mjs`, real pointer events and a real file chooser, 1280x800 and 834x1112, synthetic file): a file with a blank document, a blank board and a short row is refused naming lines 2, 3 and 4 and adds nothing; a good file adds 4 mentions with file-and-line sources; Calculate reports "D1 puts circuit C2 on board DB-2, but the circuit list puts it on board DB-1.", "S1 mentions circuit C3, which is not in the circuit list." and "Circuit C2 does not appear on any schedule."; the same file again is refused; the mentions survive a reload. Captures at both viewports were inspected. Break on purpose: with blank cells accepted again the unit tests and the harness fail (tests/red-blank-cell-accepted.log); the file was then restored. tsc clean, full src suite 0 failures, smoke 90 screens with 0 problems.

## Limits (why the row stays partial)

Nothing reads a real drawing or checks a single-line diagram: this is a plain table of what each document says. Identity is exact text with no alias handling. The circuit list and the drawings and schedules are still typed, so a mention of an unlisted document is refused by the typed rules, not fixed. One bad line stops the whole file. Verified in the live development browser at the two viewports only, on synthetic data; no qualified review, Jev review pending, no production, native or hardware claim.
