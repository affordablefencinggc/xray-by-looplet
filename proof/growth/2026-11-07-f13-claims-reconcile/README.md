# F-13 Progress quantities and claims: claimed work against measured evidence, the ugly cases and the stored-data cases (wk-ph01, 2026-11-07)

Requirement: **F-13 Progress quantities and claims** - "Claimed installed work reconciles verified measured evidence."

The 2026-10-29 package (`proof/growth/2026-10-29-field-F-13/`) proved one happy path: 12 m claimed against 10 m measured is reported, and after a second wall is measured (17.5 m)
nothing is. This package re-runs nothing of that and adds a second journey with the ordinary ugly cases and the stored-data cases, every expected table, amount and sentence
computed from the typed inputs. No application source was changed: `git diff -- src` is empty before every run and after it (recorded in each evidence JSON as `source.changes` and `source.changesAfterRun`, both empty in all fifteen).

## Analysis first: which words of the row are demonstrated, and why (decided before anything was run)

1. **"Claimed installed work".** A contract item has cumulative claims. Each claim's quantity is the difference of cumulative quantities and its amount the difference of
   cumulative amounts (quantity in exact thousandths times a rate in whole cents, rounded half up once per item per claim, so rounding never accumulates). Over the contract, falling and
   unrestated items are reported and still shown. Demonstrated (unit suite, and the 2026-10-29 browser journey for the happy path); the ugly cases below are new in the browser.
2. **"verified measured evidence".** A contract item can be linked, by choosing it from a list, to one of the project's takeoff items. The measured quantity is what that item measures NOW, counted as the
   Takeoff screen counts it: a locked scale on the verified source drawing (hash matches the recorded fingerprint), overlaps reviewed; anything else is "not counted" and said in words. The comparison is in
   thousandths. Demonstrated, with the limits in 3 and 4.
3. **"reconciles".** The LATEST claim's cumulative quantity is compared with the measured quantity; an over-claim, a removed takeoff item, a unit mismatch (never converted), evidence that cannot count and
   uncounted measurements are each said in a sentence. Not said: an UNDER-claim (claiming less than is measured is shown in the table, not reported), and earlier claims are not re-checked against the evidence as it stood.
4. **Where the owner's words reach further than the app.** The evidence is the ACTIVE drawing's takeoff only (nothing is summed across drawings or issues; the Takeoff itself counts one active drawing), claims, contract
   quantities and rates are typed, and nothing assesses or certifies a claim (the closing note says so). Whether that is "verified measured evidence" is OWNER-QUESTIONS 1 and 2.
5. **Decision: proof only.** No defect was found that makes the sentence false as the app implements it; the observations below are not fixed.

## What I ran

My own clone `C:/repos/xray-engine-w-quality`, branch `feature/proof-f13-f06-1107` from `43c5ee614`. Dev server `vite dev` on 127.0.0.1:8122 started by me and stopped by me at the end after an identity check (process id, creation time and command line compared). Installed Chrome (channel `chrome`) driven headless by Playwright, a fresh on-disk profile per run, desktop 1280x800 and tablet
834x1112, `requestPointerLock` refused in the page. The scale and the three runs are traced on the drawing with `page.mouse` (trusted pointer events); the worksheet uses locator clicks, typing and native select choice.
Nothing installed. Synthetic fixture only: `proof/growth/2026-10-22-t11-stock-lengths-packs/fixture/Synthetic-T11-Room.pdf` (400 pt scale bar = 10 m; walls of 10 m, 7.5 m and 10 m).

`browser/f13-claims-reconcile.mjs` is the journey. It exists in two versions, H1 and H2 (the whole story is under "What went wrong on the way"): **H2** has SHA-256 `ae7cf6411247873d36c0cdf8983133528dcce98e519256b7d7fc9d30f927233c` and is the file in the folder; **H1** had SHA-256 `0361d8a6a3...` (the full hash is in `green-on-H1.json`) and
differs by the diff in `browser/harness-H1-to-H2.diff` (52 lines). Checks are soft. Every expected table,
amount and sentence is computed in the file by a **replica of the rule written from the register sentence** (`replica()`: integer arithmetic in thousandths and cents, one toggle per break), from the typed inputs;
nothing is read back from the app. The replica also wrote the predictions: before any red run `node f13-claims-reconcile.mjs --predict` listed, per break, the checks whose observable the replica says the break changes
(`browser/predict-H1.txt`, `browser/predict-H2.txt`). Each red run applies one one-line break to `src`, waits until the dev server serves the broken module, runs both sizes, restores the bytes (SHA-256 and `git hash-object` equal to HEAD), and requires the failing set to equal the predicted set at both sizes.
Honest note on independence: the replica uses the same shape as the app for the "Complete" percentage (a truncating integer division), so that one column is not an independent check of rounding (observation 1).

## The inputs and the figures

Fixture: Pipe installed = Run 01 (top wall, 10 m), Cable installed = Run 02 (right wall, 7.5 m), then Run 03 (bottom wall, 10 m) is added to Pipe installed. Contract items (code, linked takeoff item or typed unit, contract quantity, rate):
PIPE (Pipe installed, m, 40, 12.50), CABLE (Cable installed, m, 8, 7.50), FILL (typed m3, 12, 33.33), TAPE (typed m, 100, 0.01).
Claim 1 to 2026-09-30: PIPE 3.333, CABLE 2, FILL 4.5, TAPE 0.5. Claim 2 to 2026-10-31: PIPE 10, CABLE 7.5, FILL 9, TAPE 1.499. Claim 3 to 2026-11-30 (state C): PIPE 9, FILL 13, TAPE 1.5, CABLE left out.

| State | What is typed or changed | Expected (replica) |
|---|---|---|
| A | claim 2 = 10 m and 7.5 m, exactly what is measured | Claim 1 this claim 206.66; claim 2 this claim 274.57, cumulative 481.23; no issue; FILL and TAPE (typed) not in the measured table |
| B | CABLE claim 2 = 7.501 | claim 2 this claim 274.58, cumulative 481.24; "Claim 2 claims 7.501 m of item CABLE to date, more than the 7.5 m measured for takeoff item Cable installed" |
| C | claim 3 added | PIPE falls (-1 m, -12.50), FILL 13 of 12 (108.33%, 433.29), CABLE not restated and carried at 7.501, TAPE 1.5 m = 0.015 rounds half up to 0.02; claim 3 this claim 120.83, cumulative 602.07; the four sentences |
| D | bottom wall joins Pipe installed | PIPE measured 20 m with 2 counted measurements; the CABLE over-claim stays |
| E | Cable's run un-assigned | CABLE measured 0 m with 0 counted measurements; over-claim 7.501 against 0 |
| F | Cable installed removed in the Takeoff | "Contract item CABLE was linked to a takeoff item that is no longer in the project, so its claims are not checked against a measurement."; CABLE leaves the measured table; one Undo and the run assigned again bring state D back |

Amounts are checked by hand too: 7.501 x 7.50 = 56.2575 -> 56.26; 13 x 33.33 = 433.29; 9 x 12.50 = 112.50; 1.5 x 0.01 = 0.015 -> 0.02 (half up).

The journey then also: refuses a claim number listed twice, a four-decimal quantity and a zero contract quantity, each in words, and shows the result unchanged afterwards; reloads and finds the links and the result; seeds 500 contract items
(claim captions 706.66 / 706.66, 779.58 / 1486.24, 615.83 / 2102.07, summed exactly in cents and rounded half up item by item) and checks the page still fits; removes four items and checks the new result; takes a project backup and restores it.

## Results

**Green (H2): PASS 17/17 checks at both sizes, 0 browser errors** (`browser/green.json`; 12 captures per size under `runs-green/`). The worksheet Calculate step took 11.7 s at desktop and 12.4 s at tablet with 500 items. The same journey on H1 also passed 17/17 at both sizes (`browser/green-on-H1.json`, `runs-green-on-H1/`).

**Eleven one-line breaks, each confirmed red as predicted (EXPECTED-RED-CONFIRMED, failing set equal to the predicted set, identical at both sizes, source restored byte for byte, `git diff --stat -- src` empty afterwards).**
Nine ran on H1 and two on H2; why is under "What went wrong on the way". The evidence is `browser/expect-red-<variant>.json` with captures in `runs-expect-red-<variant>/`.

| Variant | The one-line break (file) | Harness | Checks red (of 17 per run; same at both sizes) |
|---|---|---|---|
| `half-up-becomes-truncation` | an amount is truncated to whole cents, not rounded half up (`progressClaims.ts`) | H1 | after-refusals, 500-items, reload, removing-four, restore, stateA, stateB, stateC, stateD, stateE, stateF, undo (12) |
| `this-claim-is-the-cumulative-amount` | a claim amount is the cumulative amount, not the difference (`progressClaims.ts`) | H1 | after-refusals, 500-items, reload, removing-four, restore, stateA, stateB, stateC, stateD, stateE, stateF, undo (12) |
| `over-contract-not-reported` | a claim over the contract quantity is not reported (`progressClaims.ts`) | H1 | after-refusals, 500-items, reload, restore, stateC, stateD, stateE, stateF, undo (9) |
| `falling-claim-not-reported` | a falling claim is not reported (`progressClaims.ts`) | H1 | after-refusals, 500-items, reload, restore, stateC, stateD, stateE, stateF, undo (9) |
| `unrestated-item-treated-as-zero` | an item left out of a claim counts as zero, not carried (`progressClaims.ts`) | H1 | after-refusals, 500-items, reload, restore, stateC, stateD, stateE, stateF, undo (9) |
| `over-claim-allows-one-thousandth` | a claim 0.001 over the measurement is accepted (`constructionForm.ts`) | H1 | after-refusals, 500-items, reload, restore, stateB, stateC, stateD, undo (8) |
| `first-claim-is-the-one-compared` | the first claim, not the latest, is compared with the measurement (`constructionForm.ts`) | H1 | after-refusals, 500-items, reload, restore, stateA, stateB, stateC, stateD, stateE, stateF, undo (11) |
| `measured-quantity-read-as-run-count` | the measured quantity is the number of counted measurements (`constructionForm.ts`) | H1 | after-refusals, 500-items, reload, restore, stateA, stateB, stateC, stateD, stateE, stateF, undo (11) |
| `measured-column-shows-claimed` | the Measured now column shows the claimed quantity (`ConstructionDraftResult.tsx`) | H2 | after-refusals, 500-items, reload, restore, stateB, stateC, stateD, stateE, stateF, undo (10) |
| `backup-drops-drafts` | a project backup no longer captures the industry drafts (`projectBackupStorage.ts`) | H1 | restore (1) |
| `draft-save-drops-links` | the saved draft stores every takeoff link blank (`draftStorage.ts`) | H2 | after-refusals, 500-items, reload, restore, stateD, stateE, stateF, undo (8) |

Check names are shortened (`stateB` is `stateB-one-thousandth-over-the-measurement-is-reported`, `restore` is `restore-brings-back-the-items-and-the-result`, and so on; the full ids are in each JSON).

## What went wrong on the way (kept, not hidden)

- **The first captures showed only the top of the section.** The four captures meant to show the measured table were aimed at the section start. I added a `verdict()` step that scrolls the measured table into view, re-ran everything, and cite only the re-run captures.
- **Three H1 red runs failed setup** with "did not serve the broken module within 120 s": the Vite file watcher was late while the machine was loaded (about 60 Chrome and 69 Node processes). They passed when re-run one at a time with a 30 s pause. Waits were raised to 90 s and the seeded plan cut from 1000 to 500 items for the same reason.
- **Two H1 predictions were wrong.** `measured-column-shows-claimed`: in state A the claimed quantity equals the measured quantity, so showing the claimed one is invisible there, and the replica had predicted red for it. `draft-save-drops-quantities`: that break blanked a quantity which one of the harness's own waits reads, so the journey stalled instead of reaching the checks. Both runs are kept as `expect-red-measured-column-shows-claimed-on-H1-not-confirmed.json` and `expect-red-draft-save-drops-quantities-on-H1-not-confirmed.json`; neither is counted.
- **H2** fixed this in the replica, not in the app: `measuredShowsClaimed` is a replica toggle with its own predicted set (it is red from state B on, not A), the saved-draft break became `draft-save-drops-links` (a links-dropping saved draft; the worksheet re-reads its saved draft each time the Estimate tab is opened, so the `REOPENED` set names the checks from state D on), and the quantities variant was removed. The diff is `browser/harness-H1-to-H2.diff`. I re-ran the green run and those two variants on H2 only. The other nine stay on H1 as run: `browser/predict-H1.txt` and `browser/predict-H2.txt` differ only on the two changed variants, so the nine predictions are identical on both files, and the H1 file is committed in the evidence. I did not re-run them on H2; that is a limit, not a claim.
- A leftover `runs-expect-red-draft-save-drops-quantities/` folder holds the captures of the not-confirmed H1 attempt and belongs to that JSON only.

## Observations (not fixed; no register sentence is false because of them)

1. **The "Complete" percentage is truncated, not rounded.** 1.499 of 100 reads `1.49%`, 3.333 of 40 reads `8.33%` (8.3325), 4.5 of 12 reads `37.5%`. It is a display column; the quantity and the amount are exact. The replica shares this shape, so this column is checked for consistency only.
2. **An under-claim is silent.** Claiming less than is measured (for example 5 m claimed, 10 m measured) is shown in both columns and not reported. By code reading (`constructionForm.ts`), not driven here.
3. **Only the latest claim is compared with the measurement.** Earlier claims are not re-checked against the evidence as it stood when they were made. By code reading; the `first-claim-is-the-one-compared` break shows the harness would notice the other choice.
4. **The measurement is the active drawing's takeoff.** Nothing is summed across drawings or issues (OWNER-QUESTIONS 1).
5. **Not driven in the browser here:** a unit mismatch (the sentences are pinned in `src/studio/industries/construction/constructionClaimsForm.test.ts`, test "F-13: measured evidence that cannot be counted, a missing takeoff item and a unit mismatch are each reported, never compared"), "evidence cannot count yet" (unlocked scale or unverified source) and "uncounted measurements". Their sentences exist; I did not exercise them in this journey.

## Which captures I opened, and which I only relied on

Final H2 green run: **opened** desktop `04-stateB-over-by-0.001`, `05-stateC-falling-over-contract`, `06-stateE-cable-run-unassigned`, `07-stateF-item-removed`, `10-five-hundred-items`, `12-after-restore`, and tablet `04-stateB-over-by-0.001` and `06-stateE-cable-run-unassigned`. Red runs: **opened** `runs-expect-red-over-claim-allows-one-thousandth/desktop-1280x800` capture 04 and `runs-expect-red-draft-save-drops-links/desktop-1280x800` capture 07.
Earlier first-run captures (before the capture-target fix above) were opened too; they showed only the section head and are not kept.
**Relied on, not opened:** the other 16 green captures (desktop 01 to 03, 08, 09, 11 and tablet 01 to 03, 05, 07 to 12), all other red-run captures, and every H1-run capture. For those the checks in the JSON (text read from the page and compared with the replica) are the evidence; no image of them was read.

## Limits

- Desktop 1280x800 and tablet 834x1112 in headless installed Chrome only. No phone-size look: the global device frame cannot host this app headless, so the multi-view phone look was not done and is not claimed.
- Synthetic fixture only; one scale, three runs, four contract items (and 500 seeded ones). Typed claims; no standard encoded; nothing assesses or certifies a claim. No qualified review. Jev review is pending and is not claimed. No production, native or hardware claim.
- Nine of the eleven breaks were run on H1, not on the final H2 file (see above).

## Tests to register

None. No application source or test suite was added or changed for this row.

## Rows that would expire

None. No source file was edited. For information: `progressClaims.ts` and `projectTakeoff.ts` are listed by no ticked row; `constructionForm.ts`, `ConstructionDraftPanel.tsx` and `ConstructionDraftResult.tsx` by F-02, F-03, F-04, F-05, F-08, F-09, F-11 and F-12; `draftStorage.ts` by F-04, F-09, F-12, H-09 and H-14; `projectBackupStorage.ts` by R-08 and R-12.

## OWNER-QUESTIONS (for Daniel; the chief numbers them)

1. Is "verified measured evidence" satisfied by the ACTIVE drawing's hash-verified, scale-locked takeoff, or must a claim be checked against evidence summed across drawings and issues?
2. Should a claim be compared with the evidence only at the LATEST claim, or should every claim be checked against the evidence as it stood on its date?
3. Should an UNDER-claim (claiming less than is measured) be said in a sentence, or is silence right for a contractor's own claim?
4. The Complete percentage is truncated (1.499 of 100 shows 1.49%). Keep, or round half up like the amounts?

## Proposed register wording (not applied; the chief edits the register)

State stays **partial**. Add after the 2026-10-29 sentence: "Second journey, 2026-11-07 (wk-ph01, `proof/growth/2026-11-07-f13-claims-reconcile/README.md`): at desktop 1280x800 and tablet 834x1112 with real pointer events, 0 browser errors, 17/17 checks per size against a replica written from the register sentence: claims equal to the measurement raise nothing; 0.001 over is reported; a falling claim, a claim over the contract, an item left out of a claim (carried, not zero), half-up cents on 0.015, more evidence raising the measured quantity, a run un-assigned (measured 0), a takeoff item removed (said in words, Undo brings it back), refusals in words, a reload, 500 contract items summed exactly, a project backup and its restore. Eleven one-line breaks each red as predicted (nine on the earlier harness version, two on the final one). Remaining: the evidence is the active drawing's takeoff; only the latest claim is compared; an under-claim is silent; the Complete percentage is truncated; a unit mismatch, evidence that cannot count and uncounted measurements were not driven in this journey; Jev review pending."

Pin: Code commit `e564d72f0a63c5cac49a7dcca889483db948a22b`. Code: `src/studio/industries/projectTakeoff.ts`; `src/studio/industries/projectRecords.ts`; `src/studio/industries/IndustryDraftWorkbench.tsx`; `src/studio/industries/construction/progressClaims.ts`; `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/construction/constructionIssueText.ts`; `src/studio/industries/draftStorage.ts`; `src/studio/projectBackupStorage.ts`. Re-proof: `proof/growth/2026-11-07-f13-claims-reconcile/README.md`.
