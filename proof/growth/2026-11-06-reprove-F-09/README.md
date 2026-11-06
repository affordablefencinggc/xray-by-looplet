# F-09 re-run after the F-11 hook-ins (wk-f-reprove, 2026-11-06)

Row: **F-09 Delivery receiving** - Order, delivered, rejected and accepted quantities reconcile.

Why: the F-11 change (code commit `e46832517`, merged in wave 83) put one hook-in into `constructionForm.ts` and one into `constructionIssueText.ts`, and F-09 lists both, so the register's proof-expiry check marks the row expired. The new code only ADDS two issue kinds to the SITE SAFETY list (a permit past its last day, an open low or medium observation not already named). The delivery receiving tables, the order and docket reconciliation and the rejection list are not meant to change. This package re-runs the row's own two harnesses, unchanged, at both sizes on a clean tree and compares the result with the last pinned run. I changed no application source and made no expected-red run (the row's six standing reds in `proof/growth/2026-11-04-f09-receiving` break `deliveryReceiving.ts` and `ConstructionDraftResult.tsx`, which the F-11 hook-in does not touch).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors, 0 failures, on both harnesses. Check ids, flags, counts and capture names are identical to the last pinned run, and every one of the 36 captures is byte-identical to the last pin's.

## What I ran

- Code: branch `feature/reprove-f-rows-1106` in my own clone `C:/repos/xray-engine-w-quality`, from the wave tip `2a99900f2` (which contains `e46832517`) plus four commits that only add proof files (the copied harnesses, then the F-04, F-05 and F-12 re-proofs). HEAD for this run is `e908bf3f52f2793f6c591382068b6e00d5c37315`; `git diff 2a99900f2 HEAD -- src` is 0 bytes and both evidence files record `source.changes` / `srcChanges` empty (the journey refuses to run green with anything changed under `src`).
- Harnesses, copied unchanged from `proof/growth/2026-11-04-f09-receiving/browser` (`cmp` clean, SHA-256 equal):
  - `browser/f09-receiving-reconcile.mjs`, SHA-256 `7bb8242f10130be5c4c63a892176615206733fcad3e2b75a46d1c140db1176cf`.
  - `browser/p14-receiving-returns.mjs`, SHA-256 `bdad4e0542cc384cdd56f458454ce0819aa077d5f7953707497684a7aeb9f4c6`.
  - `browser/breaks.mjs`, SHA-256 `9c4240d8f209dd152a9a824e1602802806b80671a10351498d95ee5f2309a93f`: imported by the journey; it applies no break unless `--expect-red=<name>` is given, which I did not give.
  - `browser/f09-unit-under-breaks.mjs`, SHA-256 `29d750047b57db5858d90f9b60297e76471fd5e0b89d02631f03f754327a1a47`: copied with the others but NOT run (it applies the standing breaks to `src`).
- Setup: own dev server `vite dev` on 127.0.0.1:8122 from this clone (processes started by me: `node scripts/with-app-env.mjs ...` pid 77144, `cmd.exe` pid 80728, `vite.js` pid 67396, created 2026-11-06 16:16:33 to 16:16:34; stopped by me at the end after an identity check). Headless installed Chrome 157.0.8103.38 (the version recorded by the F-04 run on this machine; the last F-09 pin ran on an earlier build), a fresh browser context per size, desktop 1280x800 then tablet 834x1112, Playwright locator clicks (trusted mouse events), typing and native select choice. `TEMP` and `TMP` inside the clone. Nothing installed.
- Commands (both exit 0), run from the repo root:
  - `node proof/growth/2026-11-06-reprove-F-09/browser/p14-receiving-returns.mjs http://127.0.0.1:8122/ p14-baseline` -> `browser/p14-baseline.json`, log `browser/p14-baseline.log`, captures `runs-p14-baseline/`.
  - `node proof/growth/2026-11-06-reprove-F-09/browser/f09-receiving-reconcile.mjs http://127.0.0.1:8122/` -> `browser/f09-receiving-reconcile.json`, log `browser/f09-receiving-reconcile.log`, captures `runs/`.

Result per harness:

| Harness | Last pinned run (0454f5cbb) | This run (e908bf3f5) |
|---|---|---|
| `p14-receiving-returns.mjs` (baseline) | PASS, 4 checks at each size, 5 captures per size, 0 browser errors | PASS, 4 checks at each size, 5 captures per size, 0 browser errors |
| `f09-receiving-reconcile.mjs` (journey) | PASS, 58 of 58 at each size, 13 captures per size, 0 browser errors | PASS, 58 of 58 at each size, 13 captures per size, 0 browser errors |

The journey is the one the last pin describes: order PO-9 (TIMBER-90 100.5 lm, NAIL-60 10 box, GLASS-6 4 sheet) and dockets D1 to D4 typed through the screen, short, complete and over positions (TIMBER-90 over by exactly 3), rejections with reason, docket date and receiver, an other-unit line reported and never converted, conflicts and duplicates, refusals in words, a limit-size order beside PO-9, and a reload after each state, every figure computed in the harness from the typed strings. The 58 check ids are the same, in the same order, as the last pin's.

## What I read

I opened these captures with the image reader:

- `runs/desktop-1280x800/00-order-and-d1-entered.png` and `runs/tablet-834x1112/00-order-and-d1-entered.png` (first captures): docket lines for D1 (TIMBER-90 lm 40.007 delivered, 2.007 rejected, reason "Water damaged ends"; NAIL-60 box 10 delivered).
- `runs/desktop-1280x800/03-d3-over.png`: "Order PO-9: what was ordered, delivered, rejected, returned and kept": TIMBER-90 ordered 100.5, delivered 105.522, rejected 2.022, accepted 103.5, kept 103.5, "Over by 3"; NAIL-60 and GLASS-6 "Complete"; the invoice table "103.5 not invoiced yet", "10 not invoiced yet", "4 not invoiced yet"; and the three rejection lines for D1 and D3 with their reasons, then "No issues reported by this check."
- `runs/desktop-1280x800/11-final-reload.png` and `runs/tablet-834x1112/11-final-reload.png` (last captures): after the final reload both sizes show the same result: TIMBER-90 "Over by 3", NAIL-60 delivered 12, accepted 12, kept 12 "Over by 2", GLASS-6 "Complete", the invoice table "not invoiced yet" for all three, the rejection lines, and "Docket D4 lists item TIMBER-90 in m but the order has it in lm. It is not counted and not converted."
- `runs-p14-baseline/desktop-1280x800/01-return-and-invoice-entered.png`, `.../tablet-834x1112/01-return-and-invoice-entered.png`, `.../desktop-1280x800/05-after-reload.png` and `.../tablet-834x1112/05-after-reload.png` (the baseline's first and last captures): Return line 1 (R1, TIMBER-90, lm, 6, "Surplus") and Invoice 1 (INV-1 on PO-1, 2026-10-16); and after the reload "Order PO-1": TIMBER-90 ordered 100, delivered 110, rejected 4, accepted 106, returned 6, kept 100, invoiced 100 "Matches kept"; NAIL-60 10, 10, 0, 10, 0, 10, 10 "Matches kept"; "Docket D1 (2026-10-12, received by Storeman): 4 lm of TIMBER-90 rejected, reason: Split lengths." and "No issues reported by this check."

The other 27 of the 36 captures were not each opened; the harnesses read page text and stored state for every check.

## Compared with the last pinned run

Compared with `proof/growth/2026-11-04-f09-receiving/browser/f09-receiving-reconcile.json` and `p14-baseline.json` (pinned at `0454f5cbb`):

- Structure: check ids, flags and order identical for both harnesses at both sizes; capture names identical; `browserErrors` empty in both.
- Bytes: all 26 journey captures and all 10 baseline captures are byte-identical to the last pin's (SHA-256 per capture compared). Nothing to explain.
- The F-11 sentences: this journey enters no permit and no observation (the worksheet's site safety section stays empty), so it shows neither "Permit ... has expired" nor "Observation ... is still open, with ...". A text search of both evidence files for those phrases finds 0. The receiving tables, positions and rejection lines read exactly as the last pin documented them. Every F-09 check still holds.

## Limits

As in the register row: orders and dockets are typed, not read from a supplier system or a scanned docket; a rejection is a typed quantity with a typed reason, not an inspection with photographs; short and over are shown, not judged; a rejection typed on a line that is not counted is listed only in the not-counted sentence; the receiving table scrolls sideways at three-decimal quantities on desktop; persistence is the worksheet draft in this browser's localStorage across reloads (no backup or second device here); synthetic fixtures only; headless Chrome on a development server at two sizes; mouse and keyboard events, no real finger; no qualified review. No production, native, hardware or customer-data claim. Jev review is pending; this is not an approval. No expected-red run was made here: the row's six standing reds stay as proved.

Pin: Code commit `e908bf3f52f2793f6c591382068b6e00d5c37315`. Code: `src/studio/industries/construction/deliveryReceiving.ts`; `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/construction/constructionDeliveryForm.test.ts`; `src/studio/industries/construction/deliveryReceiving.test.ts`; `src/studio/industries/construction/constructionIssueText.ts`; `src/studio/industries/IndustryDraftHost.tsx`; `src/studio/industries/draftStorage.ts`. Re-proof: proof/growth/2026-11-06-reprove-F-09/README.md.
