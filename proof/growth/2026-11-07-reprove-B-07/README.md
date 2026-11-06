# B-07 re-proof on the duplicate fixes (wk-b02, 2026-11-07)

Row: **B-07 Archive and restore projects**.

Why: commits 256dcb98c (`src/studio/projectRegistry.ts`) and dc9b014c4 (`src/studio/ProjectLibrary.tsx` and the new `src/studio/projectFailureText.ts`) changed two of the row's listed files, so the row's pin (`6bdf2f33`) expired by `node scripts/proof-expiry.mjs --register` (B-01, B-04 and B-07, nothing else). This is the unchanged harness run once on the final commit. The harness is the one that proves B-01 and B-07 together; it was run in this folder as well as in `proof/growth/2026-11-07-reprove-B-01/` so that each row has its own evidence.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 5 checks per size, 0 browser errors.

## What was run

- Commit under test `dc9b014c436dbd88426e7ec58766f2f034955610` (`source.commit`, `srcChanges` empty). Own dev server, port 8124 (launcher 56052, cmd 57644, vite 63888, created 2026-11-07 09:19:31 to 09:19:32).
- Harness: `browser/b01-b07-project-library.mjs`, `cmp` identical to `proof/growth/2026-10-28-reprove-B-01/browser/b01-b07-project-library.mjs`. Real clicks, typed names and the real file chooser, fresh profile per size.
- Command: `node browser/b01-b07-project-library.mjs http://127.0.0.1:8124/` from this folder, exit 0; log `browser/b01-b07-project-library.log`; evidence `browser/b01-b07-project-library.json`; captures `runs/<size>/`.

## Compared with the last recorded run (`proof/growth/2026-10-28-reprove-B-07/README.md`, same harness)

Same 85 recorded fields and 5 checks per size (`same-name-distinct-ids`, `each-reopens-as-itself`, `archived`, `restored-intact`, `browser-errors`); only project and document ids differ. The B-07 checks: `archived` (project A leaves the Active list and is recorded as archived in the registry, its saved record kept) and `restored-intact` (restored to Active and opened: revision 2 and the drawing with the same SHA-256 as before).

## What I opened

`runs/desktop-1280x800/04-a-restored-and-open.png` (A restored and open, "Saved on this device", its drawing Synthetic-B04-Source.svg with its SHA-256). The other captures were not opened; the recorded checks carry them.

## Limits

Headless Chromium on a development server; no production, native or customer-data claim; Jev review pending.

Pin: Code commit `dc9b014c436dbd88426e7ec58766f2f034955610`. Code: `src/studio/projectArchive.ts`; `src/studio/ProjectLibrary.tsx`; `src/studio/assistant/projectSwitch.ts`; `src/studio/projectRegistry.ts`. Re-proof: proof/growth/2026-11-07-reprove-B-07/README.md.
