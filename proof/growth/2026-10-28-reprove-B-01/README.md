# B-01 re-proof, 2026-10-28 (w-reprove)

Row: **B-01 Create and name projects** - Unique IDs survive duplicate display
names.

Why: the ticked row named no code commit (`no-pin`). Its 2026-09-11 proof was
a CDP scenario that clicked with `element.click()` and set input values in
script. Daniel's decision of 2026-10-28: re-run on current code and pin, or
send back to partial.

Result: **PASS**. (The same run also re-proves B-07; see
`proof/growth/2026-10-28-reprove-B-07/README.md`.)

## What was run

- Code commit `6bdf2f330` (integration tip); the run was made at branch
  commit e60c8ef0, which differs only by proof files (`srcChanges: ""`).
  Own vite dev server on 127.0.0.1:8137.
- Harness: `browser/b01-b07-project-library.mjs`, NEW. Real mouse clicks,
  keyboard typing of the project name and the real file chooser, at
  1280x800 and 834x1112, fresh profile per run. Fixture: the synthetic B-04
  SVG (`proof/growth/2026-10-21-b04-browser-restart/fixture/Synthetic-B04-Source.svg`,
  274 bytes, sha256 `c0bfbc2a...13c08`), unchanged.
- Harness note, plainly: Playwright's `page.waitForFunction` with an async
  predicate returned before the import had happened (state read straight
  after it showed revision 1 and no drawing; 3 s later revision 2 with the
  drawing). This harness therefore polls `page.evaluate` from node for every
  state wait. Earlier harnesses that use the same pattern are not made
  unsound by it (their assertions read the state and would fail, not pass,
  if it were not ready), but the waits themselves are not to be trusted.
- Command: `node proof/growth/2026-10-28-reprove-B-01/browser/b01-b07-project-library.mjs http://127.0.0.1:8137/`
  exit 0 at 2026-10-28 14:40; log `browser/b01-b07-project-library.log`
  ends "B-01 and B-07 acceptance passed at desktop-1280x800 and
  tablet-834x1112." Evidence `browser/b01-b07-project-library.json`.

## Results (both sizes)

- "Library proof" created from the Project library (typed), drawing imported
  (revision 2, sha256 c0bfbc2a...). A second project typed with exactly the
  same name "Library proof" gets a different id; the Active list shows both
  rows named "Library proof" with distinct ids (desktop job-26b5c3c0... and
  job-67af97e4...; tablet job-6eb7d1a0... and job-1b7d417c...).
- Opening A from the list gives A's id, revision 2 and its drawing bytes;
  opening B gives B with no drawing. After a reload B is still open; A
  reopens again with revision 2 and the same hash. Zero browser errors.

## Captures (all 8 of the shared run opened and inspected)

`runs/<size>/01-two-same-name-projects.png` (two "Library proof" rows,
different ids, one "Open now"), `02-reopened-a.png` (A open: header
"Library proof", SYNTHETIC-B04-RESTART drawing, its SHA-256),
`03-a-archived.png` and `04-a-restored-and-open.png` (B-07).

## Code the behaviour depends on

`src/studio/ProjectLibrary.tsx`; `src/studio/projectRegistry.ts` (the row's
own list).

## Proposed register text (append to the B-01 row)

Code commit `6bdf2f33`. Code: `src/studio/ProjectLibrary.tsx`; `src/studio/projectRegistry.ts`. Re-proof: `proof/growth/2026-10-28-reprove-B-01/README.md`.

## Limits

Browser storage on one profile; no installed or native claim. Headless
Chrome. No production, hardware or customer-data claim. Jev review pending;
not an approval.
