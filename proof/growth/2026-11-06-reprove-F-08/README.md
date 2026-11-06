# F-08 re-run after the F-11 hook-ins (wk-f-reprove, 2026-11-06)

Row: **F-08 As-built and redlines** - Field changes link to drawing objects and revision.

Why: the F-11 change (code commit `e46832517`, merged in wave 83) put one hook-in into `constructionForm.ts` and one into `constructionIssueText.ts`, and F-08 lists both, so the register's proof-expiry check marks the row expired. The new code only ADDS two issue kinds to the SITE SAFETY list (a permit past its last day, an open low or medium observation not already named). The as-built redlines, their links to the project's drawing register and objects, and their sentences are not meant to change. This package re-runs the row's own two harnesses, unchanged, at both sizes on a clean tree and compares the result with the last pinned run. I changed no application source and made no expected-red run (the row's four standing reds, `superseded`, `unconfirmed`, `removed` and `superseded-layer1-only`, are in `proof/growth/2026-11-04-f08-redlines`; they break `asBuiltMarkup.ts` and the missing-object lines of `constructionForm.ts`, which the F-11 hook-in does not touch).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors, 0 failures, on both harnesses. Check ids, flags, counts and capture names are identical to the last pinned run.

## What I ran

- Code: branch `feature/reprove-f-rows-1106` in my own clone `C:/repos/xray-engine-w-quality`, from the wave tip `2a99900f2` (which contains `e46832517`) plus four commits that only add proof files (the copied harnesses, then the F-04, F-05 and F-12 re-proofs). HEAD for this run is `e908bf3f52f2793f6c591382068b6e00d5c37315`; `git diff 2a99900f2 HEAD -- src` is 0 bytes and both evidence files record `source.changes` / `srcChanges` empty (the journey refuses to run green with anything changed under `src`).
- Harnesses, copied unchanged from `proof/growth/2026-11-04-f08-redlines/browser` (`cmp` clean, SHA-256 equal):
  - `browser/f08-redline-cases.mjs`, SHA-256 `06d97edee682da6bc46513595d898301cc3534490bf3eac8172b788f61adfc41`.
  - `browser/f08-redlines.mjs`, SHA-256 `bcf85115779b947f8a190db39b9a350d7012b4cac3ed1760aa894ab0d0121063`.
- Setup: own dev server `vite dev` on 127.0.0.1:8122 from this clone (processes started by me: `node scripts/with-app-env.mjs ...` pid 77144, `cmd.exe` pid 80728, `vite.js` pid 67396, created 2026-11-06 16:16:33 to 16:16:34; stopped by me at the end after an identity check). Headless installed Chrome 157.0.8103.38 (the version recorded by the F-04 run on this machine; the last F-08 pin ran on 155.0.8059.82), a fresh on-disk profile per run, desktop 1280x800 then tablet 834x1112, real pointer events (`page.mouse` down and up on the drawing) for the scale, runs and marker, locator clicks, typing and native select choice for the forms, the app's own Remove button for deletions. `TEMP` and `TMP` inside the clone. Nothing installed.
- Commands (both exit 0), run from the repo root:
  - `node proof/growth/2026-11-06-reprove-F-08/browser/f08-redlines.mjs http://127.0.0.1:8122/ f08-baseline` -> `browser/f08-baseline.json`, log `browser/f08-baseline.log`, captures `runs-f08-baseline/`.
  - `node proof/growth/2026-11-06-reprove-F-08/browser/f08-redline-cases.mjs http://127.0.0.1:8122/` -> `browser/f08-redline-cases.json`, log `browser/f08-redline-cases.log`, captures `runs/`.

- One edit to a harness output, not to a harness: `browser/f08-redline-cases.json` carried React's own em dash inside the duplicate-key warning text it records (8 places). To keep the proof text ASCII I rewrote each as the JSON escape `—`, which the earlier pin's file already shows; `JSON.parse` of the file before and after gives identical content.

Result per harness:

| Harness | Last pinned run (0454f5cbb) | This run (e908bf3f5) |
|---|---|---|
| `f08-redlines.mjs` (baseline) | PASS, 7 checks at each size, 5 captures per size, 0 browser errors | PASS, 7 checks at each size, 5 captures per size, 0 browser errors |
| `f08-redline-cases.mjs` (journey) | PASS, 50 of 50 at each size, 16 captures per size, 0 browser errors | PASS, 50 of 50 at each size, 16 captures per size, 0 browser errors |

The journey is the one the last pin describes: two drawing issues of S-101 (P1 superseded by P2) and an unconfirmed S-102, redlines R1 to R6 linking runs and a marker, the sentences for a superseded issue, an unconfirmed issue, a removed object and a removed mark, a duplicate redline id, a linked redline with no id (refused in words), a 2000-character note, and a reload after each state. The 50 check ids are the same, in the same order, as the last pin's.

## What I read

I opened these captures with the image reader:

- `runs/desktop-1280x800/01-measure-p1-run-while-current.png` and `runs/tablet-834x1112/01-measure-p1-run-while-current.png` (first captures): S-101 P1 (drawing lineage "Current"), scale locked, Run 01 of 7.50 m selected on the plan.
- `runs/desktop-1280x800/12-final-reload-all-four-sentences.png`: "5 redlines, 1 linked to a current drawing and object." with the lines for R3 (superseded in the register: removes Run 01), R4 (S-102 revision A, not confirmed in the register), R6 (the current issue: removes Run 01), and the sentences "Redline R1 takes its position from a mark that is no longer on that drawing issue, so it is not linked.", "Redline R5 changes an object that is no longer recorded on that drawing issue, so it is not linked.", "Redline R3 marks up drawing S-101 revision P1, but the current revision is P2. It is not linked." and "Redline R4 marks up drawing S-102, which has no confirmed current issue in the project's drawing register, so it is not linked."
- `runs/desktop-1280x800/13-linked-redline-with-no-id-refused.png` and `runs/tablet-834x1112/13-linked-redline-with-no-id-refused.png` (last captures): "Redline 5 id: enter the identifier." in the result box.
- `runs-f08-baseline/desktop-1280x800/01-measure-run-and-marker.png`, `.../tablet-834x1112/01-measure-run-and-marker.png`, `.../desktop-1280x800/05-after-reload.png` and `.../tablet-834x1112/05-after-reload.png` (the baseline's first and last captures): S-101 P2 current with Run 01 and Mark 01, and after the reload "2 redlines, 2 linked to a current drawing and object." with R1 moving Run 01 from (150, 120.1) to (300, 200.2) at desktop and from (150, 120) to (300, 200) at tablet, as marked by Mark 01, and R2 removing Run 01.

The other 33 of the 42 captures were not each opened; the harnesses read page text and stored state for every check.

## Compared with the last pinned run

Compared with `proof/growth/2026-11-04-f08-redlines/browser/f08-redline-cases.json` and `f08-baseline.json` (pinned at `0454f5cbb`):

- Structure: check ids, flags and order identical for both harnesses at both sizes; capture names identical; `browserErrors` empty in both (the journey's duplicate-id check expects React's duplicate-key warning and passes).
- Bytes: 39 of 42 captures are byte-identical to the last pin's (all 21 desktop captures and 18 of the 21 tablet ones). Three tablet captures differ in bytes: `runs/tablet-834x1112/02-measure-s102-run-while-confirmed.png`, `runs/tablet-834x1112/03-measure-p2-two-runs-and-marker.png` and `runs-f08-baseline/tablet-834x1112/01-measure-run-and-marker.png`. Decoded and compared pixel by pixel, 4 to 6 pixels differ in each, by at most 1 in a colour channel. Not a layout or wording change.
- The F-11 sentences: this journey enters no permit and no observation (the worksheet's site safety section stays empty), so it shows neither "Permit ... has expired" nor "Observation ... is still open, with ...". A text search of both evidence files for those phrases finds 0. The redline sentences above read exactly as the last pin documented them. Every F-08 check still holds.

## Limits

As in the register row: a redline is a proposal, nothing approves or applies it, and it never edits the drawing or the model; marks are Measure markers or traces, not a cloud or dedicated redline tool; nothing is placed on the 3D model; a superseded or unconfirmed issue cannot be measured, so a redline can only name objects recorded while the issue was current; typed redlines and a link no longer in the register are unit-level only; two redlines sharing an id make React log a duplicate-key error (`ConstructionDraftResult.tsx` line 68) and superseded and unconfirmed redlines are listed in the same bullet list as linked ones (both left unfixed); synthetic fixtures only; headless Chrome on a development server at two sizes; mouse and keyboard events, no real finger; no qualified review. No production, native, hardware or customer-data claim. Jev review is pending; this is not an approval. No expected-red run was made here: the row's four standing reds stay as proved.

Pin: Code commit `e908bf3f52f2793f6c591382068b6e00d5c37315`. Code: `src/studio/industries/construction/asBuiltMarkup.ts`; `src/studio/industries/projectRecords.ts`; `src/studio/industries/IndustryDraftWorkbench.tsx`; `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/construction/constructionAsBuiltForm.test.ts`; `src/studio/industries/construction/constructionIssueText.ts`; `src/studio/sourceDrawingRevisionStatus.ts`. Re-proof: proof/growth/2026-11-06-reprove-F-08/README.md.
