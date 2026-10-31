# C-12 (b) proof (w-editor): placed notes in issued drawings, and the paper height of a note on sheets, in the PDF and in the DXF

Run date: 2026-11-01 (local).
Branch: `feature/editor-c12-issued-notes` (clone C:/repos/xray-engine-w-editor), made from the integration tip `c59305eb5` (wave 51), which already holds D-12 (3). Code commits: `92edbfe70` (notes in issued drawings), `045e15700` (paper height), `0f0ccb81b` (the comparison reads a note's lines as lines). The browser runs and the re-proofs were made on `0f0ccb81b` with a clean source tree.
Register: C-12 stays **partial**; this closes two of its remaining boundaries (the paper height on sheets, PDF and DXF; notes in issued drawings). Left: the click tool (C-12 c) and everything the row names that is not placed notes.

## What changed

1. **Notes in issued drawings.** An issued drawing set now freezes the design's notes (`placedNotes` in the issue snapshot, the list written empty when the design had none, so a missing list can only mean an issue made before notes were kept: the same rule as the free dimensions). An earlier issue is re-created with the notes it had (`extractProjectModel`), a note on a hidden layer stays hidden, and an issue that kept a note on a layer but no layer table is refused in words like every other layered object. The revision comparison lists notes added, removed and changed, each in a sentence (`"Bin store", at 1000, 7000, 2.5 mm letters, with a leader`; a reworded note reads `text: "Fire-rated wall / 60 min" -> "Fire-rated wall / 90 min"`). An issue that kept no note list is told in one line ("Notes were not recorded in Rev A") and its notes are never called added. The issued-versus-model check counts a note added, edited or removed since the issue as a change of the sheets, and says "Notes were not measured" for an issue with no list.
2. **Paper height.** A note's `heightMm` is the height of its letters on paper. `primitives()` takes the drawing scale (default the editor's 1:50), and a sheet viewport passes its own, so the letters, the distance between the lines and the arrowhead of the leader are all right on paper at 1:50, 1:100 and 1:200 (before: right only at 1:50, half height at 1:100). The PDF prints a note at exactly its paper height (before: lifted to the 5.5 pt floor of ordinary text, which is above the 1.5 mm minimum note); ordinary text keeps the floor. The DXF writes a note's text at paper height times the sheet scale, so it plots at that height at that scale, and the DXF report has a "notes" entry that says so and that text edited in CAD is not read back as a note.

## Tests (H0)

- `src/studio/architect/issuedNotes.test.ts`: 14 tests. 8 of the first 10 failed on the old code (the other 2 are guards: no leak of live notes into an old issue). Break runner: 17 of 17 deliberate breaks of the capture, the schema, the re-creation, the layer rule, the comparison and the check are caught (3 first-round breaks that got through were closed with 3 more tests).
- `src/studio/architect/notePaperHeight.test.ts`: 8 tests, 7 of them failed on the old code (the other guards ordinary text). 14 of 14 deliberate breaks caught (2 first-round misses closed).
- Both new suites must be registered in `scripts/src-test-files.json` (I put them in temporarily to run the gates and did not commit the manifest: the chief registers).
- Architect suites: 845 pass, 0 fail.

## Browser journey

`browser/issued-notes.mjs`, headless Chromium, desktop 1280x800 and tablet 834x1112, real clicks, keys and downloads, the demonstration design with two notes issued as Rev A and then changed (one reworded, one deleted, two added):
- 15 of 15 checks at each size, 0 browser errors (`browser/issued-notes.out.txt`, `browser/issued-notes.json`): the live sheet draws the 5 mm and 3.5 mm notes at 1:50, 1:100 and 1:200 at their paper heights (the Sheet default scale control), and each takes the same height on the screen at the three scales; Inspect layout of Rev A draws the notes as issued and none of the live changes; the issued PDF read back (pdf.js) holds the issued words at 3.5 mm and 2.5 mm and not the live ones; Return to live design shows the live notes; the comparison of Rev A with the live design lists the four note changes; the live PDF at 1:100 prints 5 mm, 3.5 mm and a 1.5 mm note not lifted to 5.5 pt; the DXF at 1:100 writes 500 and 350 high and at 1:200 1000 and 700; the saved Rev A is untouched.
- Red run (`--expect-red`, `browser/issued-notes.red.out.txt`): six deliberate breaks of the source, each restored afterwards, each fails a check at both sizes: an issue not recording its notes (this one stops the journey while it reads the record back, so it shows as 0 of 1 checks, not as a named check), an earlier issue re-created without its notes, the comparison not listing notes, a viewport sizing a note at the editor's scale, the PDF lifting a small note to the floor, the DXF ignoring the sheet scale. `runs-red/` keeps only the captures of the last break.
- Captures (green, `runs/`): 3 per size, all six opened and read: 01 the live sheet at 1:100 with the notes; 02 Rev A inspected, showing 60 min and Bin store with its leader and not the live notes; 03 the comparison, listing Note changed, removed and 2 added. The tablet captures of the paper (01, 02) are element captures at 1x and the note text on them is small; the readings in the checks, not the captures, are the evidence for sizes. The same six are filed in the screenshot library under C/C-12/2026-11-01 (the red ones were duplicates by hash).

## Gates

Final code `0f0ccb81b`: the whole source suite with the two new suites temporarily in the manifest: 5908 tests, 5907 pass, 0 fail, 1 skipped (15 batches); `npx tsc --noEmit` exit 0; `npm run build` exit 0; planning suites 34 of 34.

## Rows expired and re-proved (once, at the end, as the chief asked)

proof-expiry before the re-proofs: 7 of 57 ticked rows expired (C-05, C-06, C-10 through exchange.ts, drawing.ts, annotationDelta.ts and issueHistory.ts; I-08 and D-08 through sheets.ts; D-13 through issueHistory.ts; D-15 through revisionDelta.ts). All seven re-run with the newest unchanged harnesses, PASS at desktop and tablet; evidence equal to the last runs (D-13: only the order of two font names in one list differs, the same two fonts); capture differences measured in each README:
`proof/growth/2026-11-01-c12b-reprove-C-05/`, `-C-06/`, `-C-10/`, `-D-08/`, `-D-13/`, `-D-15/`, `-I-08/` (each README holds the proposed register wording and the pin line). The chief must re-pin them.

## Limits

- A note in an issue made before this change (or between wave 50 and this change) has no note list: it is re-created without notes and the check and comparison say so; nothing is guessed.
- The DXF is model space, so one scale is used for all notes: the project's sheet scale (`sheet.scale`) at export time, not the scale of each viewport. A DXF edited in CAD does not bring text back as notes.
- The paper height is proved by sizes read from the page, the PDF and the DXF, and a headless development browser on synthetic geometry. It is not a plotted-paper measurement; no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
