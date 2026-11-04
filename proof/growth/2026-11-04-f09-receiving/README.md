# F-09 Delivery docket and receiving: several dockets reconcile an order, short, complete and over, with rejections and an other-unit docket (wk-f09, 2026-11-04)

Requirement: **F-09 Delivery docket and receiving** - Received quantities reconcile order and damaged/rejected goods.

Before: partial (2026-10-24, updated 2026-10-29 by w-field together with P-14). The only browser run that touched dockets was P-14's
(`proof/growth/2026-10-29-field-P-14/browser/p14-receiving-returns.mjs`): one docket, one rejection, no second docket, no over-delivery, no
docket line in another unit. This package gives F-09 a journey of its own. It is proof only: no application source was changed (six
deliberate one-line breaks in the expected-red runs, each restored byte for byte, see below). The register status is the chief's call;
nothing here claims verified, and Jev review is pending.

Branch `feature/proof-f09-1104`, from `origin/codex/automatic-live-plan-trace-20261017` at
`0454f5cbb0bd5d0a86f7d23c6125e6aee5b7ebd5`. Dev server 127.0.0.1:8122 from this clone (`C:/repos/xray-engine-w-quality`), started by me as
PID 115008 (`node scripts/with-app-env.mjs vite dev ...`, created 2026-11-04 16:30:41), child cmd.exe PID 121144 and vite PID 76740 (both
16:30:42); identity re-checked by PID, creation time and command line before I stopped exactly those three.

## What I ran

1. **The old receiving harness, unchanged, first.** `browser/p14-receiving-returns.mjs` is a byte-for-byte copy of the P-14 harness (`cmp`
   identical). Run as `node p14-receiving-returns.mjs http://127.0.0.1:8122/ p14-baseline` at `0454f5cbb`: **PASS**, 4 checks and 5
   captures at each size, 0 browser errors, `srcChanges` empty (`browser/p14-baseline.json`, captures in `runs-p14-baseline/`). So the
   harness and the app still agree at this commit before anything new was added. (The first page load after the cold start of the dev
   server took 14 s; one warm-up request fixed that.)
2. **The new journey, green.** `browser/f09-receiving-reconcile.mjs`, installed Chrome 155.0.8059.82 headless, desktop 1280x800 then
   tablet 834x1112, Playwright locator clicks (trusted mouse events), typing and native select choice, a fresh browser context per size.
   Result `browser/f09-receiving-reconcile.json`: **PASS, 58 of 58 checks at each size, 26 captures (13 per size), 0 browser errors**.
   `source.commit` = `0454f5cbb0bd5d0a86f7d23c6125e6aee5b7ebd5`, `source.changes` = `""` (the harness refuses to run green, or to start a
   red run, with anything changed under `src`).
3. **The new journey, expected red, six named breaks, each at both sizes** (details in the table below): every one is
   **RED-AS-EXPECTED** (`browser/f09-receiving-reconcile-red-<break>.json`), 0 browser errors, 0 mismatches.
4. **The two existing unit suites on the same six breaks** (`browser/f09-unit-under-breaks.mjs`, output in `unit/`): 27 of 27 green, 27 of
   27 again after the last restore.
5. **Restore, byte for byte.** After every break the harness writes the saved original bytes back and records
   `git hash-object` against `git rev-parse HEAD:<path>` (identical for all six, in each red JSON under `restore`), then waits until the dev
   server serves the module without the break again (`restoreServed`). At the end: `git status --short` shows only this untracked folder,
   `git diff -- src` is 0 bytes, `deliveryReceiving.ts` = `53fe15a0b961bd9b79191e65b7dbb1aacfb7b521` and `ConstructionDraftResult.tsx` =
   `6db5bc4f1cf52bde0cb552906af8d707a36710e2`, equal to `HEAD`.

### The journey, per size (everything typed through the screen)

Order PO-9 (2026-10-10): TIMBER-90 **100.5 lm**, NAIL-60 **10 box**, GLASS-6 **4 sheet**. Every expected figure is computed in the harness
in integer thousandths from the strings it types (`milliOf`, `fmt`, `reconcile` in the script); nothing is read back from the app to
decide what is right. The harness also checks that what is on screen after each step equals what it typed, that the stored draft holds
exactly the typed strings, and that the screen's two tables agree with each other.

| Step | What is typed | Receiving row (Ordered / Delivered / Rejected / Accepted / Returned / Kept / Position) |
|---|---|---|
| Docket D1, 2026-10-12, Storeman | TIMBER 40.007 lm, 2.007 rejected "Water damaged ends"; NAIL 10 box, 0; GLASS 4 sheet, 4 rejected "Cracked in transit" | TIMBER 100.5 / 40.007 / 2.007 / 38 / 0 / 38 / **Short by 62.5**; NAIL 10 / 10 / 0 / 10 / 0 / 10 / Complete; GLASS 4 / 4 / 4 / 0 / 0 / 0 / **Short by 4** |
| Docket D2, 2026-10-14, Foreman | TIMBER 62.5 lm, 0; GLASS 4 sheet, 0 | TIMBER 100.5 / **102.507** / 2.007 / **100.5** / 0 / 100.5 / **Complete** (delivered is more than ordered; only the accepted 100.5 counts); GLASS 4 / 8 / 4 / 4 / 0 / 4 / Complete |
| Docket D3, 2026-10-16, Storeman | TIMBER 3.015 lm, 0.015 rejected "Chipped corners" | TIMBER 100.5 / 105.522 / 2.022 / 103.5 / 0 / 103.5 / **Over by 3** |
| Reason on D3 cleared, then put back | | same figures; sentence "Docket D3 rejects 0.015 of TIMBER-90 with no reason recorded." and the list entry "no reason recorded"; back to no issues |
| Docket D4, 2026-10-17, Foreman | TIMBER **500 m** (other unit), 5 m rejected "Wrong unit supplied"; NAIL 2 box, 0 | TIMBER **unchanged** (no 500, 495 or 605.522 anywhere, one timber row only); NAIL 10 / 12 / 0 / 12 / 0 / 12 / Over by 2; sentence "Docket D4 lists item TIMBER-90 in m but the order has it in lm. It is not counted and not converted."; the 5 m rejection is not listed |

Hand-check, by me, for the three timber states: 100.5 - (40.007 - 2.007) = 62.5 short; 40.007 + 62.5 = 102.507 delivered, 102.507 - 2.007 =
100.5 accepted = ordered, complete; 102.507 + 3.015 = 105.522 delivered, 2.007 + 0.015 = 2.022 rejected, 105.522 - 2.022 = 103.5 accepted,
103.5 - 100.5 = 3 over. Glass: 4 - 4 = 0 accepted (short by 4); 8 delivered - 4 rejected = 4 accepted (complete).

Then, in the same session:

- **Reload** (and again at the very end): every field equals what was typed, the stored draft (`xray.industry-drafts.v1:<project>`, read
  in the page) equals the typed strings, Calculate gives the same tables, the same sentence and still no trace of the 500 m line.
- **Walk:** TIMBER-90 ordered again in m (reported, "The second line is not added, because the units cannot be summed", ordered stays 100.5
  lm); a second TIMBER-90 line on docket D2 (reported, "Only the first line is counted"); refusals in words (see Self-walk); a duplicate docket
  number; a duplicate order id; then a second order PO-BIG with BIGITEM ordered 999999999.999 lm and delivered 999999999.999 with 0.001 rejected
  (accepted 999999999.998, "Short by 0.001", exact) beside PO-9, whose rows must not change; all of it removed again.

### Expected red: six breaks, three layers

Each break is one exact text replacement (`browser/breaks.mjs`). The harness applies it, then fetches the module from the dev server and
requires the served text to contain the break (and not to before), runs the journey, restores, and requires the served text to be clean
again. Every check lists the breaks under which it must fail; the verdict needs the failed set to equal that list, per size.

| Break | Layer and what it does | Failed at desktop / tablet (of 58) | Still green |
|---|---|---|---|
| `other-unit-counted` | engine `deliveryReceiving.ts`: the unit-differs line is still reported but its `continue` is removed, so 500 m is added | 14 / 14 (from D4 on: figures, "no trace of 500 m", "rejection of the other-unit line not listed", reload, walk, final) | the sentence "not counted and not converted" check stays green: it is reported and counted at once |
| `rejections-ignored` | engine: the running rejected total never grows, so accepted = delivered; the rejection list is untouched | 22 / 22 (all figure checks from D1) | all rejection-list and reason checks, the two-tables-agree checks |
| `float-drift` | engine: `milli` multiplies by 1000 without rounding | 17 / 16 (D3 on: Rejected reads 2.0220000000000002; at desktop the wider cell also makes the table scroll) | everything before D3 |
| `position-from-delivered` | engine: short/complete/over is decided from delivered, not kept | 19 / 19 (D1 on) | the figure columns where no position is involved, the lists |
| `order-units-summed` | engine: the same item ordered in another unit is still reported but added to the first line | 3 / 3 (only the walk step that orders it) | everything else |
| `display-over-from-delivered` | display `ConstructionDraftResult.tsx`: "Over by" is printed from delivered minus ordered; the engine is right | 16 / 16 (D3 on: Over by 5.022 instead of 3) | engine-only checks |

Exact failed ids for each break are in each red JSON (`summary.failedChecks`, and `mismatches` is empty).

Unit layer on the same breaks (`unit/f09-unit-summary.json`): `other-unit-counted` 1 of 27 fails ("a unit different from the order is
reported and not counted or converted"), `rejections-ignored` 5, `float-drift` 1 ("a quantity of 0.29 and 1.005 is exact"),
`position-from-delivered` 3, `order-units-summed` 2, and **`display-over-from-delivered` 0 of 27**: the display's own copy of the Over-by
arithmetic is covered by this browser journey and by no unit test.

Where a break at one layer could have been masked by another: the form (`constructionForm.ts`) passes units, quantities and reasons through
unchanged and the display prints what the engine returns, so no layer hides a break in another; I confirmed that by the red results, and
by breaking the display separately. What does mask: the screen's internal consistency. Under every engine break the receiving table and
the invoicing table still agree with each other (kept equals accepted, "no issues reported"), and under `rejections-ignored` the rejection
list still names the 2.007 lm rejection beside a Rejected column of 0 (captured: red `02-d2-complete.png`). Only the hand-check against typed
inputs fails.

How the expected-failure sets were made: reasoned from each break before running, then each break was run once at desktop as a discovery run
(`browser/discovery/`), which showed three corrections that I made to the sets after reading what failed: `float-drift` does not change the
PO-BIG row (999999999.999 * 1000 happens to be exact), `float-drift` also fails the "tables fit" check (the drift digits widen a cell until the
table scrolls), and `order-units-summed` also changes the order-line sentence check (the order is then in m, so every lm docket line is reported
instead). A first full run at both sizes then showed that the "tables fit" failure happens at desktop only (the tablet column is wider); the check
is now tagged desktop-only (`redViewports`) and everything below was re-run. The only change after that: `order-units-summed` was run once more with the capture filter widened to keep capture 08 (the one
place that break shows); the other five red runs and the green run used the script before that one-line filter change, which affects only
which red captures are kept. The unit script was re-run after I made its text ASCII-safe; the numbers above are from that run.

## What I read myself

Every capture below was opened and looked at. D = desktop 1280x800, T = tablet 834x1112.

Green (`runs/`, 13 per size). The desktop captures of the final run are byte-identical (sha-256) to those of my first debug run, which I
opened, except 09 and 10b, which I opened from the final run. For tablet I opened all twelve of an earlier run of the same fixture and, from
the final pinned run, 01, 02, 03, 05 and 10b again; the remaining tablet captures of the final run (00, 04, 06 to 11 except 10b) were not
re-opened and were not byte-compared with the earlier ones.

- `00-order-and-d1-entered.png` (D, T): Docket line 1 (D1, TIMBER-90, lm, 40.007, 2.007, "Water damaged ends") and the start of line 2.
- `01-d1-short.png` (D, T): receiving and invoicing tables after D1: TIMBER Short by 62.5, NAIL Complete, GLASS Short by 4 (Accepted 0, invoicing
  "Matches kept" at kept 0); two rejections listed with docket, date, receiver, reason; "No issues reported by this check."
- `02-d2-complete.png` (D, T): TIMBER Delivered 102.507, Accepted 100.5, Complete; GLASS Delivered 8, Rejected 4, Accepted 4, Complete.
- `03-d3-over.png` (D, T): TIMBER 105.522 / 2.022 / 103.5, Over by 3; three rejections listed, each with its reason; no issues.
- `04-reason-missing.png` (D, T): same figures; fourth bullet "Docket D3 (...) 0.015 lm of TIMBER-90 rejected, no reason recorded." and the
  sentence "Docket D3 rejects 0.015 of TIMBER-90 with no reason recorded."
- `05-d4-other-unit-not-counted.png` (D, T): TIMBER unchanged, NAIL Over by 2, three rejections, and "Docket D4 lists item TIMBER-90 in m but the
  order has it in lm. It is not counted and not converted." (the end of the explanatory note sits under the sticky "Report a problem" bar at desktop).
- `06-d4-other-unit-line-entered.png` (D, T): Docket line 7 typed as D4, TIMBER-90, m, 500, 5, "Wrong unit supplied", and the start of line 8.
- `07-after-reload.png` (D, T): the same figures and sentence after a reload.
- `08-orderline-unit-conflict.png` (D, T): the extra order line TIMBER-90 in m: sentence "Order PO-9 lists item TIMBER-90 in lm and again in m.
  The second line is not added, because the units cannot be summed."; TIMBER ordered still 100.5 lm.
- `09-refusal-too-big.png` (D, T): "Docket line 9 delivered quantity: value is outside the supported numeric range." under Calculate.
- `10-big-order-beside-po-9.png` (D, T): PO-9 unchanged and PO-BIG below it. At desktop the PO-BIG receiving table is wider than its 496 px
  column, so it scrolls inside its own region and Kept and Position are off screen; at tablet it fits and shows 999999999.998 and "Short by 0.001".
- `10b-big-receiving-table-scrolled-to-its-end.png` (D, T): the same table scrolled to its right end: Kept 999999999.998, Position Short by 0.001; at
  tablet it looks the same as 10 because nothing needs scrolling.
- `11-final-reload-*` (D, T): after the whole walk and a second reload the screen is back to PO-9 alone with D4's other-unit sentence.

Expected red (`runs-red-<break>/`, 8 per break, 10 for `order-units-summed`): I opened 12 of the 50, the ones that show each break, at both
sizes: `other-unit-counted` 05 (Delivered 605.522, Rejected 7.022, Kept 598.5, "Over by 498", and a listed 5 m rejection beside the sentence that says it
is not counted); `rejections-ignored` D 02 and T 03 (Rejected 0 and Accepted equal to Delivered in the table, while the list above still names the
2.007 lm rejection; Over by 5.022); `float-drift` 03 (Rejected 2.0220000000000002; at desktop the row is cut off at the right edge);
`position-from-delivered` 02 (TIMBER and GLASS "Over by 0" instead of Complete); `order-units-summed` 08 (TIMBER-90 in m, ordered 150.5, delivered 500,
and the lm dockets D1, D2 and D3 reported as not counted); `display-over-from-delivered` 03 (Over by 5.022 where the kept figure gives 3). The other 38
red captures were not opened; the red verdicts rest on page-text checks.

Baseline (`runs-p14-baseline/`, 5 per size): all ten opened. They show the P-14 story (PO-1: Kept 100, invoiced 110, "Over by 10", then a credit note
brings it to "Matches kept"; the rejection first without and then with the reason "Split lengths"; the same after a reload). Nothing odd.

Also read: `browser/f09-receiving-reconcile.json` (each check with its id, the rows it read, the source block, 0 browser errors), the six red JSONs
(break text, served-module proof, restore hashes, failed ids), `browser/discovery/`, `unit/f09-unit-summary.json` and the unit text files.

## What I relied on

- The app's own rules: `deliveryReceiving.ts` (accepted = delivered - rejected, kept = accepted - returned, short/complete/over from kept, a docket
  line in another unit or an item not on the order skipped and reported, a repeated item on one docket counted once, a rejection needs a reason),
  the form parser in `constructionForm.ts` (three decimals, at most 1,000,000,000, rejected not above delivered, header-and-lines refusals) and the
  sentences in `constructionIssueText.ts`. I read them to choose the fixture; the harness's expectations are its own integer arithmetic and the
  app's printed sentences, so the harness agrees with the stated rules, not necessarily with a rule neither of us noticed.
- The worksheet's per-project draft save (`IndustryDraftHost.tsx`, `draftStorage.ts`, localStorage key `xray.industry-drafts.v1:<project id>`), read
  independently of the screen by importing the same key helper in the page, as the F-03 package did.
- The two existing unit suites (`deliveryReceiving.test.ts`, `constructionDeliveryForm.test.ts`) for what a browser run does not drive.
- Playwright and installed Chrome 155 headless, the repo's own Vite dev server on 8122; nothing was installed or upgraded.

## Limits

- Orders and dockets are typed, not read from a supplier system or a scanned docket; a rejection is a typed quantity with a typed reason, not an
  inspection with photographs; short and over are shown, not judged (the register's own remaining boundary stands).
- This journey has no returns and no invoices: they are P-14's (`proof/growth/2026-10-29-field-P-14`), re-run unchanged as the baseline. The
  position here follows accepted, which equals kept only because nothing is returned; the kept-after-return arithmetic is P-14's.
- Persistence shown is the worksheet draft in this browser's localStorage across reloads. No backup/restore and no second device or clean machine
  (B-09, B-12, B-13 keep those boundaries); F-03's package showed the construction draft through a backup and a restore.
- Only desktop 1280x800 and tablet 834x1112, as the brief fixes. The multi-view-audit phone frame was not run: this is an unattended headless run
  with no UI change. No phone result is claimed.
- The expected-red runs show these six breaks are caught; they do not prove that every possible defect is.
- Observation, not changed: a rejection typed on a line that is not counted (other unit, item not on the order) is not listed anywhere; only the
  "not counted" sentence names the docket and item. Capture 05 shows the 5 m rejection absent from the list. Whether that is the right choice is a
  product decision; it does not make the acceptance sentence false.
- Observation, not changed: the rejection list and the issue sentences are drawn as one run of bullets under the tables with no heading between
  them (captures 04, 05, 08), so a reader cannot tell a rejection from a finding except by wording.
- Observation, not changed: at the three-decimal limit on desktop the receiving table scrolls horizontally (capture 10, 10b); at tablet it fits.
- Observation, not changed: "Over by" is computed again in `ConstructionDraftResult.tsx` from kept and ordered instead of printing the engine's
  figure, so the engine and the display each hold a copy of that arithmetic; only this journey covers the display's copy (0 of 27 unit tests do).
- F-03's finding about the 2000-character text cap (raw validation text, the worksheet locks until reload) applies to these text fields too; it was not
  retested here.
- No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- No defect was found that makes the acceptance sentence false, and no browser error in any run.

## Self-walk

- **Empty:** nothing entered gives "Nothing entered yet" and no delivery section (`empty-says-nothing-entered`); an order with no lines is refused
  as "Order 1: add at least one order line for PO-9." and a docket with no lines as "Docket 1: add at least one docket line for D1."
  (`order-without-lines-is-refused-in-words`, `docket-without-lines-is-refused-in-words`); a blank delivered quantity is refused as "...enter the value
  (0 if none)." (`refusal-blank-delivered-quantity`).
- **Duplicate:** a second docket numbered D1 is refused as "Docket 5: D1 is listed more than once." and a second order PO-9 as "Order 2: PO-9 is
  listed more than once."; removing the row brings the figures back exactly (`duplicate-docket-number-is-refused-in-words`,
  `dupdocket-removed-figures-match-the-hand-check`, `duplicate-order-id-is-refused-in-words`); the same item twice on one docket counts once and
  says so (`dupline-*`); the same item ordered in two units is reported, not added (`orderline-*`).
- **Huge:** 1000000001 is refused as outside the supported range; 0.0005 as more than 3 decimals; -1 as not an explicit decimal; rejected 3 of 2
  delivered as "more than the 2 delivered" (`refusal-*`); and at the limit, 999999999.999 ordered and delivered with 0.001 rejected gives exactly
  999999999.998 and "Short by 0.001" beside PO-9 (`big-limit-quantity-stays-exact-in-thousandths`, `big-second-order-does-not-change-po-9`).
  Not retested: a 2001-character text (F-03).
- **Reload:** twice, after D4 and after the whole walk: every field, the stored draft and the figures are as typed and as computed
  (`reload-*`, `final-reload-*`).

## Proposed register wording (for the chief)

Is ALL of the acceptance sentence ("Received quantities reconcile order and damaged/rejected goods") demonstrated? **Yes for the sentence as
worded.** Two dockets against one order go from short (62.5 lm) to complete (accepted 100.5 although 102.507 was delivered) and a third makes it over
(by 3); a damaged-goods rejection carries its reason, docket, date and receiver and is subtracted from what is accepted, a fully rejected delivery
leaves the item short until it is redelivered; a docket line in another unit is reported and neither counted nor converted, and its rejection is not
counted; every figure agrees to the thousandth with an independent hand computation at desktop and tablet, survives a reload twice, and fails under six
deliberate breaks in the engine and in the display. The register's own remaining boundary stands (typed, not read from a supplier system or a scanned
docket; a rejection is a recorded reason, not an inspection; short and over are shown, not judged; no standard, no qualified review, Jev pending), so
I would keep the state **partial** unless the chief decides that boundary sits outside the acceptance sentence.

> Update 2026-11-04 (wk-f09): F-09 now has a browser journey of its own. Order PO-9 (TIMBER-90 100.5 lm, NAIL-60 10 box, GLASS-6 4 sheet) is
> reconciled by four typed dockets. After D1 timber reads Delivered 40.007, Rejected 2.007 (reason recorded), Accepted 38, Short by 62.5, and glass,
> delivered 4 and all 4 rejected, reads Short by 4; after D2 timber reads Delivered 102.507, Accepted 100.5, Complete, and glass, redelivered, Complete;
> after D3 (0.015 rejected with a reason) timber reads Delivered 105.522, Rejected 2.022, Accepted 103.5, Over by 3. A rejection with its reason is listed
> with docket, date and receiver; with the reason cleared it is reported "no reason recorded" and the figures do not change. A docket line typed in m
> for an item ordered in lm (500 delivered, 5 rejected) is reported ("not counted and not converted") and changes nothing; a good line on the same
> docket is counted; the same item ordered in another unit and an item twice on one docket are reported and not added. Quantities are exact in
> thousandths, including 999999999.999 beside the first order. Blank, too large, four-decimal, negative and rejected-over-delivered values and a
> duplicate docket or order are refused in words. Everything is the same after a reload, twice. Proved at desktop 1280x800 and tablet 834x1112 in
> headless Chrome 155 with real events, 58 checks per size computed from the typed inputs in the harness, 0 browser errors, 26 captures, with a green
> run and six expected-red runs (other-unit docket counted: 14 fail; rejections ignored: 22; float drift: 17 desktop and 16 tablet; position from
> delivered: 19; order units summed: 3; display Over-by from delivered: 16; every other check stays green, source restored byte for byte), and the
> existing unit suites fail 1, 5, 1, 3, 2 and 0 of 27 on the same breaks. Remaining: orders and dockets are typed, not read from a supplier system or a
> scanned docket; a rejection is a recorded reason, not an inspection with photographs; short and over are shown, not judged; returns and invoices are
> P-14's; a rejection on a line that is not counted is not listed; persistence shown is the worksheet draft across reloads, not a backup or another
> machine. No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim. Code commit
> `0454f5cbb0bd5d0a86f7d23c6125e6aee5b7ebd5`. Proof: `proof/growth/2026-11-04-f09-receiving/README.md`.

## Files

- `browser/f09-receiving-reconcile.mjs` (the journey; `--expect-red=<break>`, `--viewport=desktop|tablet`, `--tag=name`),
  `browser/breaks.mjs` (the six breaks, apply and restore with hash proof, served-module probe), `browser/f09-unit-under-breaks.mjs`.
- `browser/f09-receiving-reconcile.json` (green), `browser/f09-receiving-reconcile-red-<break>.json` (six reds), `browser/discovery/` (the
  desktop-only discovery runs and the first full run's float-drift record, kept for honesty; not the pinned evidence).
- `browser/p14-receiving-returns.mjs` (unchanged copy of the P-14 harness) and `browser/p14-baseline.json`.
- `runs/`, `runs-red-<break>/`, `runs-p14-baseline/` (captures), `unit/` (green, green after restore, one run per break, summary JSON; the test
  reporter's tick symbols are replaced by `[pass]`, `[fail]` and `[info]` to keep the text ASCII).
- Captures were also filed in the screenshot library under `C:/Users/danie/Pictures/xray/xray/F/F-09/2026-11-04/` (54 copied, 32 duplicates skipped
  by hash across `runs/`, `runs-p14-baseline/` and the six red folders; one `--label` per folder: `f09-journey`, `f09-p14-baseline`,
  `f09-red-<break>`).

Pin: Code commit `0454f5cbb0bd5d0a86f7d23c6125e6aee5b7ebd5`. Code: `src/studio/industries/construction/deliveryReceiving.ts`; `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/construction/constructionDeliveryForm.test.ts`; `src/studio/industries/construction/deliveryReceiving.test.ts`; `src/studio/industries/construction/constructionIssueText.ts`; `src/studio/industries/IndustryDraftHost.tsx`; `src/studio/industries/draftStorage.ts`. Re-proof: proof/growth/2026-11-04-f09-receiving/README.md.
