# E-06 Apply and remove a price book: analysis (proof only)

Row: E-06 "Impact preview preserves manual overrides and supports undo" (partial, stays partial). Written 2026-11-10 by wk-r14 on `feature/proof-e06-1110`. Analysis first, proof only: NO source file, test, register row or manifest was edited (twelve ticked E rows list the pricing files, so this package read and ran them and changed nothing). The expected-red runs changed one served module in flight through a browser route; nothing on disk.

## 1. The three cited journeys, run unchanged on the tip

Run on integration tip `cc04ba830` (copies in `browser/` are byte-identical to the originals, checked with `cmp`; logs in `drift/`).

| Cited harness | Cited by | On the tip, unchanged | What drifted |
|---|---|---|---|
| `e06-apply-price-book.mjs` | register body, `proof/growth/2026-10-22-e06-apply-price-book` | PASS at both sizes (before [1,1,1], applied [2,1,1], undone [1,1,1], 0 errors) | nothing |
| `e06-history.mjs` | second 2026-10-29 update, `proof/growth/2026-10-29-e06-removal-history` | PASS, 2 runs, 22 checks, 14 captures | nothing |
| `e06-remove-book.mjs` | first 2026-10-29 update, `proof/growth/2026-10-29-pricing-p06-e06` | FAIL, exit 1 | STALE HARNESS, not a product failure: it reads the library field `lastRemoval`, which the later history slice replaced by the list `removals`, and it waits for the marker `[data-last-removal]`, which no longer exists in the source. A one-line copy that reads `removals.at(-1) ?? lastRemoval` still fails waiting for the marker (`drift/e06-remove-book-history-field-copy.log`, diff in `drift/e06-remove-book-to-history-field-copy.diff`). The history journey above is the live proof of removal; the first-update README now describes a state the product has left. |

`tests/moved-words.mjs` looks up every UI string and data attribute each harness waits for in the non-test source (`tests/moved-words.out.txt`): all strings not found are built from templates or fixtures ("Apply to N line(s)", "Remove N line(s)", "Your rate for one unit (AUD)", "Priced worksheet (n)", fixture names) except `data-last-removal`, which really moved (it is the stale-harness cause above).

Pricing unit suites on the tip: `node --test` over every `src/studio/pricing/*.test.ts`: 280 tests, 280 pass, 0 fail (`drift/unit-pricing.log`). `priceBookApply.test.ts` has 17 tests; it covers currency but NOT tax basis or tax percent (see 5).

## 2. The new journey (`browser-new/e06-apply-analysis-journey.mjs`)

Synthetic fixtures only (`fixture/a-r1.csv` to `a-r5.csv`: invented codes A-POST, A-RAIL, A-PAL, A-CAP, A-GATE and one line with no code). One book "E06 analysis rates" with five revisions imported through the real file chooser, six priced lines (quantities 2 to 7, subtotal AUD 710.50). Real clicks, desktop 1280x800 and tablet 834x1112, then a look at plain 390x844 (the multi-view device frame cannot host the app headless; phone is a look, not a verification). Predictions for the breaks were committed before any red run (commit `a06ea7741`).

| Stage | What it proves | Desktop | Tablet |
|---|---|---|---|
| S1 setup | six lines on revision 1; subtotal equals the arithmetic of the fixtures | ok | ok |
| S2 preview of revision 2 | 3 will change, 3 cannot be applied; arrows 10.00 -> 11.50 (+1.5), 3.00 -> 3.00 (+0), 100.00 -> 120.00 (+20); reasons in words: "Unit differs (ea to m); no unit conversion is applied.", "Stock code is not in the new revision.", "No stock code to match against the new revision." | ok | ok |
| S3 other currency, other tax basis | revision 3 (NZD) and revision 4 (tax inclusive): every line skipped, Apply disabled, the reason names currency or tax | ok | ok |
| S4 keep a line | the count moves to "1 manual"; previews and keeps change nothing stored (record byte-identical, 6407 characters before and after) | ok | ok |
| S5 apply | the three lines re-pinned to revision 2, the others stay; subtotal AUD 833.50 = 710.50 + 123.00 exactly | ok | ok |
| S6 reload, undo | pins and undo record the same after a reload; Undo puts every pin back exactly and clears the record; subtotal back to 710.50 | ok | ok |
| S7 two windows | a second tab of the same profile opens read-only with Take Over Session; after taking over it applies once; the first tab loses the session, its Apply button is absent; stored pins are the revision 2 pins, once, no line lost or doubled | ok | ok |
| S8 undo is one level | apply revision 5 over revision 2, undo returns to the revision 2 pins, and there is no second Undo: the earlier apply cannot be undone from the app | ok | ok |
| S9 undo after the book was removed | refused in words ("A line changed after the price book was applied (it was removed). Nothing was restored."), nothing changes; undo the removal, then undo the apply works | ok | ok |

Result: desktop 24 of 24 checks, tablet 24 of 24, 0 console or page errors at both; phone look: all 24 readings come out the same as at tablet, plus the 4 observations, no error. After merging the newest tip the journey was run again (section 8).

Observations (recorded, not failures):

- The preview shows rates per unit and counts lines. It shows no amount and no total; the +AUD 123.00 appears only in the worksheet subtotals after the apply.
- A line whose rate does not move (A-PAL 3.00 -> 3.00) is counted under "will change" (3 will change though only 2 rates differ) because its revision pin moves.
- The rate delta is printed without fixed decimals: (+1.5), (+20), (+0).
- At 1280x800 and 834x1112 the Apply button sits below every line card (about 150 px per line), so with many lines the estimator scrolls past all of them to reach it (observed with six lines; not measured beyond that).
- The undo of an apply is ONE level: a second apply makes the first permanent. Removals keep 10 undo steps; applies keep 1.

## 3. Take Over Session needed a second click at times (S7)

Before the journey clicked again, the S7 wait for the second tab to become the editing window timed out in 3 of 6 attempts at tablet and phone (desktop 3 of 3 passed): tab B still showed "Project is currently open in another window ... while <id> holds the session. Take Over Session | Retry", with NO message that the click was refused (stuck captures in `runs/stuck-take-over/`; logs `drift/green-first-attempt-s7-timeout.log`, `drift/green-second-attempt-tablet-take-over-stuck.log`), and tab A still showed the editor. The code for that case sets "The other window still has this project open. Editing stays locked." (`WorkspaceStartup.tsx`, result `still-held` when the other window does not yield within one heartbeat of 5 s); that text was not on the page in the captures. The journey now clicks Take Over Session again, up to four times, and records the count: desktop needed 2 clicks, tablet 1, phone 1, and in every case the window took over. Cause not established (headless Chromium, BroadcastChannel and Web Locks, two pages in one context, a machine shared with other agents' jobs). A probe at tablet with an idle first tab took over on the first click (`tests/probe-take-over.mjs`, `tests/probe-take-over-tablet-834x1112.json`). This is a finding about the session lock, not about apply; it is reported, not chased.

## 4. Expected-red: six route-served breaks (`browser-new/run-breaks.mjs`, `breaks-result.txt`)

Method: the browser fetches the dev server's copy of one module, one exact string is replaced (checked present once), the changed copy is served; the journey checks the changed module was really served (4 times per run, every run). Predicted red checks were written in `predictions-breaks.json` and committed first. All twelve runs (6 breaks x 2 sizes) matched the prediction exactly: predicted-but-green none, red-but-not-predicted none.

| Break (one string in one served module) | Red checks (each size) |
|---|---|
| M3 `priceBookApply.ts`: a kept line is no longer kept | 1 (S4 keeping moves it to manual) |
| M5 `priceBookApply.ts`: undo leaves the undo record in place | 3 (S6 undo clears the record, S8 no second undo, S9 undo apply after the removal is undone) |
| M7 `ApplyRevisionSection.tsx`: the plus sign of an increase is dropped | 1 (S2 arrows) |
| M8 `priceBookApply.ts`: another currency no longer stops a line | 1 (S3 currency) |
| M9 `priceBookApply.ts`: another tax basis no longer stops a line | 1 (S3 tax basis) |
| M10 `priceBookApply.ts`: another unit no longer stops a line | 7 (S2 counts, S2 reasons, S4, S5 pins, S5 subtotal, S7 two) |

M10 is the one that matters to an estimator: with the unit check off the preview (captures opened, `runs/break-M10-unit-ignored/desktop-1280x800-S2-preview-of-revision-2.png`) says "A-RAIL Will change, Rate 12.00 -> 1.20 (-10.8)": a per-each line of quantity 3 would be re-priced with a per-metre rate. S6 stays green under M10 on purpose (it compares with the state it started from), and S8 and S9 compare with earlier states: the predictions said so and were right.

## 5. Edge probe: what the planner does on four cases nothing tests (`tests/apply-edge-probe.mjs`, `.out.txt`, `.json`)

Reads and runs the shipped `planPriceBookApply`, `applyPriceBookPlan` and `undoPriceBookApply` (not a suite; it records behaviour and asserts nothing):

1. Same tax basis, another tax PERCENT: the line is skipped with "Tax basis differs between revisions." The wording names the basis although only the percent differs. No unit test and no browser journey covered the tax branch before this package (S3 and M9 now do the basis half; the percent half is only this probe).
2. A stock code and a unit that differ only in letter case or surrounding spaces still match (status change). This is by design in the code (`toLocaleLowerCase`, `trim`).
3. A rate that does not move: status change, delta "0", the line is re-pinned to revision 2 and the library revision goes up; undo puts it back.
4. An OLDER revision can be previewed and applied for a line already on a newer one (13 -> 12, "-1"); nothing marks it as a step back.

## 6. What this says about the row's sentence

"Impact preview preserves manual overrides and supports undo." For priced worksheet lines it holds at both sizes: the preview does not write anything, a kept line is counted and not touched (red when broken), the apply moves exactly the lines the preview promised, undo restores pins exactly, also after a reload, and refuses in words when a line was removed. The register's three stated boundaries stand and nothing here closes them: lines priced from the material register are skipped by design (unit tests only; not exercised in the browser here), there is no manual-rate concept on a line (manual means a line the estimator keeps in the preview; per the code the choice is an input to the plan and is not stored), and only the last apply can be undone. The row is not ticked by this package.

## 7. Who lists which file (cost of changing it; `node scripts/who-lists.mjs`)

- `priceBookApply.ts` and `ApplyRevisionSection.tsx`: named only by the unticked E-06, so a change there expires no ticked row.
- `RemovePriceBookSection.tsx`: named by no row.
- `priceBooks.ts`: named by 14 ticked rows (E-01 to E-04, E-07, E-10, E-11, E-12, E-14, E-15, I-09, J-09, P-11, T-13). `PriceBookPanel.tsx`: 12 ticked E rows. A change to either expires those rows; a new module or css file does not.

Source changes that would help (NOT built, nothing edited): show the money impact in the preview (per line quantity x rate difference and a total) from `ApplyRevisionSection.tsx` plus a new module (expires nothing); say "tax" in the reason when only the percent differs (`priceBookApply.ts`, expires nothing); keep a short history of applies like the removals (touches the library schema in `priceBooks.ts`, which expires 14 rows, so it needs a decision first).

## 8. Merged tip

Merged integration tip `2db1b7aab` into the branch (21 commits, none touches `src/studio/pricing`; the pin commit below did not move). The new journey was run once more on the merged tree at desktop and tablet (tag `green-merged`, `runs/green-merged/`, `browser-new/e06-apply-analysis-green-merged.json`, log `runs/green-merged/green-merged-run.log`): 48 of 48 checks (24 per size), 0 console errors; Take Over Session needed one click at both sizes.

## 9. What was opened and what was relied on

Opened and read (image): desktop S2 preview, tablet S2 preview, phone S2 preview, desktop S5 after apply, desktop S7 tab B after apply (final), tablet S7 tab A (read-only), desktop S9 end state, both stuck-take-over captures, break captures M10 desktop S2 and M7 tablet S2. Desktop S5 and S9 were opened from the earlier green run of the same journey, not from the final one. Relied on without opening: the other 10 captures of the final green runs (desktop S5, S7 tab A, S9; tablet S5, S7 tab B, S9; phone S5, S7 tab A and B, S9), the other 58 break captures, the 12 captures per size from the unchanged cited harnesses in `runs/desktop-1280x800` and `runs/tablet-834x1112`, and the `green-merged` captures. Those are covered by the journey's stored-state checks, which read localStorage directly, not by pixels. The phone view is a look in a plain 390x844 viewport, not a verification.

Every non-duplicate capture is also filed in the screenshot library `C:/Users/danie/Pictures/xray/xray/E/E-06/2026-11-10/` with `shot-filer.mjs` (labels apply-analysis, apply-merged, cited-harness, cited-removal-stale, take-over-probe, take-over-stuck, break-M3 to break-M10; red ones carry `red` in the name). Two failing captures of the stale removal harness were first filed as green by mistake and were deleted from the library and filed again as red.

## 10. Questions for the owner

- Should the impact preview show money (per line and a total) as well as rates? The estimator's decision is about dollars; today the total appears only after the apply.
- Should a line whose rate does not move be counted as "will change" and re-pinned (it keeps estimates reproducible against revision 2) or listed as unchanged?
- Should applies be undoable more than one level, as removals are (10)? Today a second apply makes the first permanent.
- Is "manual override means a line the estimator keeps in the preview" acceptable for the row, or should a line carry its own manual rate that survives every apply?

## 11. Limits

Synthetic fixtures; one book; headless Chromium at two sizes plus a plain phone look; the material-register skip is not exercised in the browser here; the tax-percent case is a probe, not a journey; the Take Over Session cause is not established; Jev review is pending and nothing here claims approval; no production, native or hardware claim.

Pin: Code commit `c6f26bfe2a41b232723e5cec924eba11367e45e1`. Code: `src/studio/pricing/priceBookApply.ts`; `src/studio/pricing/priceBookApply.test.ts`; `src/studio/pricing/ApplyRevisionSection.tsx`; `src/studio/pricing/priceBooks.ts`; `src/studio/pricing/PriceBookPanel.tsx`; `src/studio/pricing/priceBooks.css`. Re-proof: `proof/growth/2026-11-10-e06-apply-analysis/README.md`.
