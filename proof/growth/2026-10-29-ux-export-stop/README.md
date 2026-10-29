# U-08 remainder: exports (w-services, 2026-10-29)

Branch `feature/ux-export-stop`, from wave base b8bb1d4e9.
- Code commits: 301b0ac19 and 58c9e286c.
- Proof: this package.

## What was measured first

The chief asked for a status line and a stop on PDF/CSV export. I timed the exports before adding anything, so as not
to add a line that only flashes:

| Export | Time | How measured |
|---|---|---|
| Takeoff summary CSV and evidence CSV | none to show | built synchronously inside the click (`src/studio/TakeoffItemsPanel.tsx`, `exportCsv` and `exportEvidenceCsv`): the click returns with the file made, so a status line or stop has nothing to cover |
| Evidence manifest (Checks > Evidence & exports) | 21 to 43 ms | with a 45 MB drawing open, `browser/export-stop.json` (`manifestMs`) |
| Vector sheet PDF (Design) | 39 to 49 ms at 5 to 50 walls, 115 to 145 ms at 200 walls | `timing/sheet-pdf-timing.ts` and its log; the button already reads "Preparing vectors..." while it runs |
| Portable project archive (.xray) | 2.9 to 3.0 s with a 45 MB drawing | `browser/export-stop.json` (`archiveMs`) |

The CSV and PDF exports finish in well under a second, so they get no new line. The portable archive is the one
export long enough to need one. Its panel said "Preparing and verifying project files..." with no step and no stop.
The draft quote PDF belongs to w-pricing (`PriceBookPanel.tsx`) and was not touched or timed here. Price-sheet import
also stays with w-pricing.

## Change (`src/studio/persistence/ProjectPortableArchive.tsx`)

While the archive exports, the status line names the step:
- "collecting saved records and original drawings"
- then "packing and checking the files"
- and in both cases: "Nothing is downloaded until it is packed."

A Stop export button sits next to it. Stop counts like the existing project-change guard at every boundary, so
nothing past it is delivered. The line then says "Archive export stopped. No file was downloaded."

Collecting and packing a large drawing hold the page for about a second at a time. A click on Stop export made
meanwhile waits in the browser's input queue. The export gives that queue one turn before each check, so the click
still counts at the next boundary; the second break below proves this.

Archive import is unchanged and still shows only "Preparing and verifying project files...".

## Tests

`src/studio/persistence/ProjectPortableArchive.scope.test.ts` is already registered. It gains 4 tests:
- the steps are reported in order, and a stop during packing creates no file, no download and no notice
- a stop during collecting never starts packing
- a stop click queued while collecting held the page still counts
- the panel source carries the step texts, Stop export and the stopped notice

The other suite that covers this file, `adversarialCancelFiles.test.ts`, still passes; there is no new AbortController.

- Red before the code: `tests/red-before-code.log` (3 red).
- Break 1, `tests/red-break-stop-ignored.log`: the panel never passes the stop to the export.
- Break 2, `tests/red-break-no-queue-turn.log`: there is no turn for the queue before each check. The queued-stop
  test goes red.

Gates, `tests/gates.log`, at 58c9e286c:
- run-src-tests: 5053 tests, 5052 pass, 0 fail, 1 skipped
- tsc: clean
- build: passes
- planning suites: 34 of 34 pass
- No ticked row lists this file.

## Browser journey

`browser/export-stop.mjs` runs headless installed Chrome at 1280x800 and 834x1112 with a fresh profile and the real
file chooser. It generates a 45 MB synthetic PDF with the U-08 fixture generator.

1. Open the drawing. Go to Project > Project library > Export Portable Archive (.xray).
2. The status line names the step and shows Stop export (`01-exporting.png`). Every text the line shows is logged by
   an observer, because the page is held while packing.
3. Stop export is clicked with a real mouse click at the button. The log reads, in order:
   - "Exporting the archive: collecting ... Stop export"
   - "Stopping the archive export: ..."
   - "Archive export stopped. No file was downloaded."

   No download fires (`02-stopped.png`).
4. Export again and leave it alone. "New project.xray" downloads at 47,190,674 bytes, larger than the drawing, and the
   success notice shows (`03-downloaded.png`).

Runs:
- Green: `browser/export-stop.json`, PASS at both sizes, no browser errors.
- Red with break 1: `browser/export-stop-red-stop-ignored.json`, RED-AS-EXPECTED. At both sizes the archive
  downloads although Stop was clicked, and the line reads "Archive prepared for ..." (`runs-red-stop-ignored/`).

I opened and read every capture listed above.

## Limits

- The stop takes effect at the next boundary: after collecting, or after packing. The work under way finishes first,
  and the line says so ("the step under way finishes, then nothing is downloaded"). Moving the packing off the page
  thread would let it stop sooner and keep the page responsive. That is a bigger change and was not made.
- The page is unresponsive for about a second at a time during a 45 MB archive export. This was measured, not
  changed.
- Archive import, price-sheet import and the draft quote PDF have no stop.

## Proposed register wording (U-08, append)

"Exports 2026-10-29 (w-services): exports were timed before adding anything.
- The takeoff CSVs are built inside the click.
- The evidence manifest takes 21 to 43 ms with a 45 MB drawing.
- The vector sheet PDF takes under 0.15 s at 200 walls.
None of these needs a status line. The portable archive export took about 3 s with a 45 MB drawing. It now names
its step (collecting, packing) and offers Stop export; a stop downloads nothing and says so. A stop clicked while the
page is held counts at the next boundary. Green at both sizes; red at both sizes when the stop is disconnected; every
capture inspected. Code commits 301b0ac19 and 58c9e286c. Proof:
proof/growth/2026-10-29-ux-export-stop/README.md.
Remaining: price-sheet import (w-pricing), archive import, draft quote PDF (w-pricing); the archive's packing still
holds the page about a second at a time."
