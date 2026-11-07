# B-01 re-proof on the duplicate fixes (wk-b02, 2026-11-07)

Row: **B-01 Create and name projects** - Unique IDs survive duplicate display names.

Why: commits 256dcb98c (Duplicate restarts the history of every kept document workspace, `src/studio/projectRegistry.ts`) and dc9b014c4 (a refused copy or open says one plain sentence, `src/studio/ProjectLibrary.tsx` and the new `src/studio/projectFailureText.ts`) changed two of the row's listed files, so the row's pin (`6bdf2f33`) expired by `node scripts/proof-expiry.mjs --register` (B-01, B-04 and B-07, nothing else). This is the unchanged harness run once on the final commit.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 5 checks per size, 0 browser errors.

## What was run

- Commit under test `dc9b014c436dbd88426e7ec58766f2f034955610` (`source.commit` in the result, `srcChanges` empty). Own dev server, port 8124, restarted after the commits (launcher 56052, cmd 57644, vite 63888, created 2026-11-07 09:19:31 to 09:19:32).
- Harness: `browser/b01-b07-project-library.mjs`, a copy of `proof/growth/2026-10-28-reprove-B-01/browser/b01-b07-project-library.mjs`, `cmp` identical (not edited). Real mouse clicks, typed names and the real file chooser, fresh profile per size. Fixture: the synthetic B-04 SVG, unchanged.
- Command: `node browser/b01-b07-project-library.mjs http://127.0.0.1:8124/` from this folder, exit 0; log `browser/b01-b07-project-library.log` ends "B-01 and B-07 acceptance passed at desktop-1280x800 and tablet-834x1112."; evidence `browser/b01-b07-project-library.json`; captures `runs/<size>/01..04-*.png`.

## Compared with the last recorded run (`proof/growth/2026-10-28-reprove-B-01/browser/b01-b07-project-library.json`)

The same 85 recorded fields; the only fields that differ are project and document ids (fresh each run), so there are 0 non-identity differences. Per size, 5 checks, as in the last run: `same-name-distinct-ids` (two projects typed with exactly the same name get different ids and both are listed), `each-reopens-as-itself` (project A reopens with revision 2 and its drawing's SHA-256, also after a reload), `archived`, `restored-intact`, `browser-errors` (0).

## What I opened

`runs/desktop-1280x800/01-two-same-name-projects.png` (two "Library proof" rows with different ids, one Open now) and `runs/tablet-834x1112/03-a-archived.png` (the library on the Archived list, "Library proof archived. Its saved work is kept on this device."). I did not open the other six captures; the recorded checks carry them.

## Limits

Headless Chromium on a development server; no production, native or customer-data claim; Jev review pending. The duplicate itself is proved in `proof/growth/2026-11-06-b03-save-as-duplicate/README.md`.

Pin: Code commit `dc9b014c436dbd88426e7ec58766f2f034955610`. Code: `src/studio/ProjectLibrary.tsx`; `src/studio/projectRegistry.ts`. Re-proof: proof/growth/2026-11-07-reprove-B-01/README.md.
