# D-09 re-proof, 2026-10-28 (w-reprove)

Row: **D-09 Drawing revisions and supersession** - Old revision remains
retrievable and visibly superseded.

Why: the ticked row named no code commit (`no-pin`). Its 2026-10-18 proof
imported SVGs through the store API and filled the register by setting values
in script. Daniel's decision of 2026-10-28: re-run on current code and pin,
or send back to partial.

Result: **PASS**.

## What was run

- Code commit `6bdf2f330` (integration tip); the harness ran at branch
  commit 33f8884d, which differs from 6bdf2f33 only by proof files
  (`srcChanges: ""`). Clone `C:\repos\xray-engine-w-reprove`, branch
  `feature/reprove-unpinned`. Own vite dev server on 127.0.0.1:8137.
- Fixture: `fixture/make-fixture.mjs` (new, deterministic, synthetic) makes
  two one-page A3 PDFs of an invented drawing A-101:
  `Synthetic-D09-A101-P1.pdf` (sha256 `e4bb1f30...9022ae`) and
  `Synthetic-D09-A101-P2.pdf` (sha256 `967b0c66...a7203e`, adds an internal
  wall line and prints revision P2).
- Harness: `browser/d09-revisions.mjs`, NEW. Real file chooser for both
  imports, mouse clicks, keyboard typing into the register fields, and
  keyboard Arrow keys in the native selects (source file, drawing family,
  superseded issue, Current plan).
- Command: `node proof/growth/2026-10-28-reprove-D-09/browser/d09-revisions.mjs http://127.0.0.1:8137/`
  exit 0 at 2026-10-28 14:14; log ends "D-09 acceptance passed at
  desktop-1280x800 and tablet-834x1112." Two earlier attempts failed in the
  harness: one locator matched both issues (P2's card names P1 as the issue
  it supersedes), fixed by matching the card's own file-name heading; and
  the first captures were scrolled so P1's status badge sat under the
  dialog header, fixed by centring P1's card header.

## Results (both sizes)

1. P1 imported with Open drawing, P2 with the Project dialog's Open; two
   project documents with the fixture hashes.
2. P1 registered as a new drawing (Synthetic boundary plan, A-101,
   Architectural, P1, 2026-01-02); after Confirm source metadata it reads
   Current.
3. P2 added as a linked revision that explicitly supersedes P1 (P2,
   2026-02-03): both read "Needs review" (P2's card: "Explicitly supersedes:
   Synthetic-D09-A101-P1.pdf"); P1 still says it is the explicitly selected
   current issue pending review.
4. P2 confirmed and Set as current issue: P1 reads **Superseded**, P2 Current.
5. P1 retrieved: the Current plan selector switched the workspace to P1;
   Measure shows Synthetic-D09-A101-P1.pdf (the plan without the P2 wall),
   and its lineage panel reads "DRAWING LINEAGE - NOT CURRENT ... Drawing
   A-101 - Revision P1 ... Measurement paused: This drawing issue is not
   confirmed as current in the source drawing register."
6. With P1 active the register still reads P1 Superseded ("Active in
   workspace"), P2 Current; identical after a reload.
7. Zero browser errors.

## Captures (all 10 opened and inspected)

`runs/<size>/01-both-need-review.png`, `02-p1-superseded-p2-current.png`
(Superseded badge on P1, Current on P2), `03-p1-retrieved-in-measure.png`
(P1 file and NOT CURRENT lineage), `04-register-with-p1-active.png`,
`05-after-reload.png`.

## Code the behaviour depends on

`src/studio/domain.ts`; `src/studio/sourceDrawingRegisterModel.ts`;
`src/studio/SourceDrawingRegister.tsx`; `src/studio/store.ts` (the row's own
list); plus `src/studio/CalibrationPanel.tsx` and
`src/studio/calibrationRevision.ts`, which show the retrieved issue as not
current in Measure.

## Proposed register text (append to the D-09 row)

Code commit `6bdf2f33`. Code: `src/studio/domain.ts`; `src/studio/sourceDrawingRegisterModel.ts`; `src/studio/SourceDrawingRegister.tsx`; `src/studio/store.ts`; `src/studio/CalibrationPanel.tsx`; `src/studio/calibrationRevision.ts`. Re-proof: `proof/growth/2026-10-28-reprove-D-09/README.md`.

## Limits

Two single-page PDF issues of one drawing; no title-block extraction,
automatic revision ordering or comparison overlay is claimed. Headless
Chrome. No production, native, hardware or customer-data claim. Jev review
pending; not an approval.
