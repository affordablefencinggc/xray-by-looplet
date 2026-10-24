# UI entry points - sheet controls and PDF export made reachable

Not a register row, so there is no tick. Requested by the chief on 2026-10-22 after Daniel's complaint
that he cannot see changes in the app: two features I had listed as hard to find in
`planning/WHERE-TO-SEE-IT.md` are now reachable without hunting.

**Changed afterwards (2026-10-25, `proof/growth/2026-10-25-drawings-resize-limits`):** the plan now comes first on Sheets & files, above the Manage sheets block, so the plan and its resize bar are on the first screen. The sheet controls are therefore one tap away rather than on the first screen: a **Sheet controls** button in the heading row opens the block and brings it to the top. This package's harness was updated to tap it when it is there; the evidence in this package and its pinned verifier are the proof of the earlier layout.

## Where to see it (click path)

1. **Sheet controls (D-04, D-05, D-06).** Open the app, click **Drawings > Open drawing** and choose a
   PDF with more than one page. Under **Sheets & files** the "Manage sheets: rename, archive, recover,
   group" block is already open: Active and Archived tabs, Group by discipline, Export sheet register,
   and Edit sheet, move up, move down and Archive on every sheet. With a one-page PDF the block stays
   closed so the drawing remains in view, and its heading says what is inside; one click opens it.
2. **PDF export.** Click **Design > Architectural workspace > Load demonstration > Drawing sheets**.
   **Export sheet as PDF** is in the first block, beside Add drawing sheet, Duplicate sheet and Archive
   sheet. No scrolling. The original **Export vector PDF** button above the paper preview is unchanged.

## Changes

- `src/studio/Studio.tsx`: the Manage sheets disclosure opens when the active drawing has more than one
  page, and its heading now reads "Manage sheets: rename, archive, recover, group".
- `src/studio/architect/ArchitectSheets.tsx`: the export handler is now one function used by both
  buttons, and a new "Export sheet as PDF" button sits in the first block of the tab. Both give the
  same PDF and the same busy and error behaviour.

## Evidence

Harness `browser/ui-entry-points.mjs`: real clicks, installed Chrome, a fresh profile per case, at
desktop 1280x800 and tablet 834x1112. Positions are read from the rendered page and compared with the
viewport, so "reachable" means inside the screen with no scrolling.

- A four-page PDF: the details element is open on arrival, and the Archive button, Group by discipline
  and the Archived tab are all inside the viewport (`01-multi-page-manage-open.png`).
- A one-page PDF: closed, the heading is inside the viewport and reads "rename, archive, recover,
  group", and one click opens the controls (`02-single-page-manage-after-click.png`).
- The Drawing sheets tab: "Export sheet as PDF" is inside the viewport the moment the tab opens, next
  to Add drawing sheet, and a click downloads `A-101.pdf` (a real PDF over 5 KB) with no error shown
  (`03-export-in-first-block.png`).

Result in `browser/ui-entry-points.json`: 2 runs of 3 checks, 3 images each, zero browser console or
page errors; `browser/ui-entry-points.log` ends "UI entry-point acceptance passed at desktop-1280x800
and tablet-834x1112." All 6 images were viewed.

Gates: `h0/src-tests.log` is the full `node scripts/run-src-tests.mjs` (exit 0) and `h0/typecheck.log`
is `npx tsc --noEmit` (exit 0). The standing smoke gate `scripts/smoke-all-screens.mjs` was run after
the change; its result is recorded in `smoke/` and in the report.

## Limits

- Opening the block by default pushes the drawing preview down on a multi-page drawing: the first
  screen is the sheet register, and the drawing is below it. This is the intended trade-off; it can be
  reversed by removing the condition.
- Development browser only; no production, native, mobile or hardware claim. The tablet run is an
  834x1112 viewport, not a device.
- Jev review pending; no Jev approval is claimed.

## Commit-pinned verification

Code commit: `4e0cad75e791a8f5158c502d5720df9888f0f5d0`. Proof commit:
`6da1e7cdd3eb39b8af1c1e46365bfc7c555e0b66`. `verify.mjs` checks: the code commit's scope and that its parent had
only the lower export button; the full-suite and typecheck logs; the smoke-gate record (90 screens, 0
problems); the browser evidence for both runs - each control's recorded position inside the viewport, the
summary text, the A-101.pdf download and every capture's sha256; that WHERE-TO-SEE-IT.md carries the new
click paths and every capture it lists is tracked; and that this addendum touches only this record,
`verify.mjs`, `verification.log` and `walkthrough.md`. Output: `verification.log`.
