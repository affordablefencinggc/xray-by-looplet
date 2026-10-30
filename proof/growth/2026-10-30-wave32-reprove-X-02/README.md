# X-02 re-proof on the wave 32 tree (2026-10-30, re-proof worker for the chief xray-engine-ad)

Row: **X-02 Versioned data schema**

Why: wave 32 changed files this row lists or depends on since its last pin (`6bdf2f33`): src/studio/ProjectRecoveryNotice.tsx (wave 32 changes, commit 8649b7593: the recovery notices go through safeErrorText; it also reaches Studio.tsx). Harness reaches the project recovery notice, its Retry and Download actions and the stored record.

Result: **PASS at desktop 1280x800 and tablet 834x1112 against the dev server, 0 browser errors. The production-build half of the last pin was NOT re-run (see What was run).**

## What was run

- Code commit `f18496c0` (HEAD of the clone C:/repos/xray-engine-b0, branch `merge/wave-1030s`, the chief's merge clone). No product code changed for the run: the harness evidence records the source tree clean under src (where it records it). Nothing installed. The chief's dev server on 127.0.0.1:8140; installed Chrome or Playwright Chromium as the harness chooses, headless; real pointer and keyboard input; TEMP and TMP inside the clone, throwaway profiles removed by the harness.
- Harness: `browser/x02-unsupported-schema.mjs`, copied unchanged (cmp identical) from `proof/growth/2026-10-28-reprove-X-02/browser`, the package that pinned this row at `6bdf2f33`.
- Command: `node proof/growth/2026-10-30-wave32-reprove-X-02/browser/x02-unsupported-schema.mjs http://127.0.0.1:8140/ dev`; exit 0 at the first attempt; log `browser/x02-dev.log`; evidence `browser/x02-dev.json`; downloads kept in `runs/dev-<size>/xray-saved-project-record.txt`. Recorded source commit f18496c0a53e7103ae7909b0d87e7c788c4b959c, srcChanges empty. The previous pin also ran the same harness against a local production build (`vite build` plus `scripts/preview-built.mjs`, label 'built'); I did not build, because the brief limits this job to the chief's dev server on 8140 and the disk is 99 percent full (a build writes dist). The built run is therefore not refreshed: chief to decide whether it is needed.

## Results and hand checks

Three checks per size, all pass: refused (the notice is the only thing in the central workspace; text 'This project was saved by a newer version of X-Ray. Unsupported project schema version 99; expected 2.'; the stored record is 108 bytes with FNV-1a eec8a721, the value the row names; buttons 'Retry loading saved project' and 'Download saved project record'; notice box 1256x162 at desktop and 810x216 at tablet, so no horizontal overflow), retry-still-refused (bytes unchanged after a real click on Retry), download-equals-stored (the downloaded xray-saved-project-record.txt is 108 bytes, SHA-256 47c8c748...9a38, equal to the stored bytes). Zero browser errors. The kept download files are byte-identical to the 2026-10-28 package's.

## Against the previous evidence

Compared with `proof/growth/2026-10-28-reprove-X-02/browser/x02-dev.json` with the volatile keys dropped: four differences, all in the list of script URLs the page loaded (recorded under the refused check, 2 per size). The 2026-10-28 run loaded `https://grok.com/grok-app-builder/extensions.js` as its first script (the observation 'outside the row' in that README); this run loads only the dev client entry `http://127.0.0.1:8140/@id/virtual:tanstack-start-dev-client-entry`. That is the expected effect of the owner's 29 Oct decision to drop the grok extensions script, not a change to the row's behaviour. Every figure and every text is identical, including the boxes (1256x162 and 810x216) and the hashes.

## Captures

Opened with the Read tool: dev-desktop-1280x800/02-after-retry-and-download.png: header 'Untitled project' with 'Not saved: needs attention', Drawings > Sheets & files, the card 'SAVED WORK NEEDS ATTENTION - Your saved project has been preserved' with the refusal sentence, 'Editing is paused so a blank workspace cannot replace your saved work...', both buttons side by side, and nothing else in the workspace; a 'Report a problem' bar at the bottom. dev-tablet-834x1112/01-refused.png: the same card with the text wrapped to the left and both buttons to its right, nothing cut off. Other captures were not opened individually.

## Limits

As in the row. Headless browser on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval. The chief applies the register text.

## Proposed register text (append to the row)

Re-run and pinned 2026-10-30 on the wave 32 tree (ProjectRecoveryNotice.tsx changed): PASS in headless Chrome at desktop 1280x800 and tablet 834x1112 against the dev server, 0 browser errors, every figure the same as the re-proof at `6bdf2f33` (the page no longer loads the grok extensions script). The production-build run of the earlier pin was not repeated.

Code commit `f18496c0`. Code: `src/studio/persistence.ts`; `src/studio/persistence.test.ts`; `src/studio/ProjectRecoveryNotice.tsx`. Re-proof: `proof/growth/2026-10-30-wave32-reprove-X-02/README.md`.
