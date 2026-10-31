# C-08 follow-up (w-editor): the level select of "One copy on another level" is no longer cut off at tablet width

Run date: 2026-10-31 (local).
Code commit: `91b1259d1` on `feature/editor-level-select-css` (clone C:/repos/xray-engine-w-editor), which is the integration tip `db420a28a` plus a merge of the C-08 branch `feature/editor-next-rows` at `509db983e`. Nothing under engine/python changed. Nothing was installed.
Register row: C-08 (partial; stays partial). Zero expiry: only `TransformPanel.tsx` and `transformPanel.css` changed, and no ticked row lists either (proof-expiry: 56 of 56 ticked rows current, 0 expired).

## What was wrong

In the C-08 package (`proof/growth/2026-10-31-c08-copy-to-level/`) the "Put the copy on level" select wrote where the selection is inside the option text: "Ground (where the selection is)". The inspector column is 156 px wide at 834 px, so the select showed "Ground (where the selec". Measured with the select's own font: that text needs 154 px, and the room inside the select is 150 px at 1280x800 and 120 px at 834x1112, so it was cut off at both sizes.

## What changed

The option is the level's name. A line under the select, "The selection is on Ground." (`data-testid="selection-level-note"`, class `arch-transform-on-level`, 11 px, wraps), says where the selection is. A first attempt also set widths on the select in the CSS; a deliberate break of it was not caught, because `.arch-field select` in architect.css already sets `width: 100%`, so that rule was removed.

## Evidence

1. Browser journey `browser/level-select.mjs` (`level-select.json`, `level-select.out.txt`; red: `level-select.red.json`, `level-select.red.out.txt`), real pointer events, headless Chromium: 6 checks held at desktop 1280x800 and at tablet 834x1112 (the options are exactly the level names; the note reads "The selection is on Ground."; every option fits inside the select, widest 37 px against 150 and 120 px of room; the select and the note stay inside the column; choosing Ground shows its name whole). Red run: 2 deliberate breaks (the marker back inside the option text: 3 of 6 checks held, the fit check measured 154 against 150 and 120; the note not shown: 4 of 6 held), each red at both sizes: "every break was caught".
2. Captures `runs/desktop-1280x800/01-level-select.png` and `runs/tablet-834x1112/01-level-select.png`, opened and read: the select reads "Level 1" and the line under it says the selection is on Ground. `runs-red/` holds the last break (the note not shown). The red captures were not opened.
3. The C-08 journey of the earlier package was re-run on this code with one check text changed (it now checks the note): `proof/growth/2026-10-31-c08-copy-to-level/browser/copy-to-level.out.txt` 33/33 at both sizes, and `copy-to-level.red.out.txt` all 6 breaks caught at both sizes.
4. Gates (`tests/run-log.txt`, `tests/gates/`): architect suites 773 pass, 0 fail; the whole source suite with the transformsToLevel suite temporarily in the manifest 5836 tests, 5835 pass, 0 fail, 1 skipped (15 batches); `tsc --noEmit` clean; `npm run build` built; planning suites 34 pass; proof-expiry 56 of 56 current, 0 expired.

## Limits

- At 834 px the "Copy as" select still reads "One copy on another l...": its option text is also longer than the select. The existing option "Copies round the point above" is cut the same way, so it is left as it is.
- A level name longer than the select is cut by the browser as for any select.
- No unit test: the change is markup and a line of text, proved by the journey and its red run.
- Headless development-browser proof on the demonstration design; no production, native or hardware claim. Jev review is pending and nothing here claims approval.
