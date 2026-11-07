# B-04 re-proof on the duplicate fixes (wk-b02, 2026-11-07)

Row: **B-04 Reopen recent projects** - Latest saved revision and source sheets return after restart.

Why: commits 256dcb98c (`src/studio/projectRegistry.ts`) and dc9b014c4 (`src/studio/ProjectLibrary.tsx` and the new `src/studio/projectFailureText.ts`) changed two of the row's listed files, so the row's pin (`6bdf2f33`) expired by `node scripts/proof-expiry.mjs --register` (B-01, B-04 and B-07, nothing else). This is the unchanged harness run once on the final commit.

Result: **PASS**, 5 checks, 0 browser errors.

## What was run

- Commit under test `dc9b014c436dbd88426e7ec58766f2f034955610` (`source.commit`, `srcChanges` empty). Own dev server, port 8124 (launcher 56052, cmd 57644, vite 63888, created 2026-11-07 09:19:31 to 09:19:32).
- Harness: `browser/restart-acceptance.mjs`, `cmp` identical to `proof/growth/2026-10-28-reprove-B-04/browser/restart-acceptance.mjs` (that is the 2026-10-21 harness with only its fixture path changed; assertions unchanged; not edited here). One persistent profile; the browser process is closed and relaunched between phases (new OS process each time, desktop 1280x800 then tablet 834x1112).
- Command: `node browser/restart-acceptance.mjs http://127.0.0.1:8124/` from this folder, exit 0; evidence `browser/browser-restart.json` ("result": "PASS"), log `browser/restart-acceptance.log`, captures `browser/*.png` (5).

## Compared with the last recorded run (`proof/growth/2026-10-28-reprove-B-04/browser/browser-restart.json`)

The same 67 recorded fields, the same 5 checks. Differences: project and document ids (fresh each run), the Chrome version (155.0.8059.82 -> 157.0.8103.38) and the date text in the library rows (10/28/2026 -> 11/7/2026). No other field differs. What the checks show, as before: the synthetic SVG imported (274 bytes, sha256 c0bfbc2a...13c08) with the project at revision 2 and saved revision 2; a sibling project created from the library; after the browser is closed and relaunched the last active project (the sibling) is restored and project A is reopened from the library with revision 2, the same document id and the same drawing bytes; the same after a second relaunch at 834x1112.

## What I opened

`browser/tablet-reopened-project.png` (project A reopened at 834x1112: "Saved on this device", Synthetic-B04-Source.svg, 274 B, its SHA-256 c0bfbc2a...13c08). I did not open the other four captures; the recorded checks carry them.

## Limits

A browser-process restart on one profile, not an installed or native app restart. Headless Chromium on a development server. No production, hardware or customer-data claim; Jev review pending.

Pin: Code commit `dc9b014c436dbd88426e7ec58766f2f034955610`. Code: `src/studio/ProjectLibrary.tsx`; `src/studio/projectRegistry.ts`; `src/studio/assistant/projectSwitch.ts`; `src/studio/persistence.ts`; `src/studio/documents.ts`. Re-proof: proof/growth/2026-11-07-reprove-B-04/README.md.
