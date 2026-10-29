# F-13 Progress claims reconciled with the project's measured takeoff (w-field, 2026-10-29)

Requirement: **F-13 Progress quantities and claims** - Claimed installed work reconciles verified measured evidence.

Before: gap (assessed 2026-09-10: "Progress claims reconciling installed work to verified measurement are not implemented"). Since
then the construction worksheet gained a progress claims section (commits `5af3185a`, `e425a2ac`: cumulative claims, exact cents,
over-contract and falling claims reported), but nothing tied a claim to a measurement. This package adds that tie. The register
status is the chief's call; nothing here claims verified, and Jev review is pending.

## What changed (code commit `6b7636b2`, branch `feature/field-f13-claims-takeoff`, on top of the F-02 branch `87d6e295`)

- `src/studio/industries/projectTakeoff.ts` (new): reads the project's takeoff items and what each measures now, counted with the
  Takeoff screen's own functions (`listTakeoffMeasurements`, `computeTakeoffTotals`): only measurements on a locked scale on the
  verified source drawing, with overlaps reviewed, are counted; the rest are counted as "not counted". `takeoffSourceReady` is the
  same check the Takeoff screen makes before it counts anything (the active drawing's original bytes are open and match its
  recorded fingerprint; a sample never counts).
- `projectRecords.ts`: the records a worksheet may link to now carry the takeoff as well as the drawing register.
- `IndustryDraftWorkbench.tsx` (the host) builds both, only while the construction worksheet is open, and passes them down. The
  panel still reads no store; Studio.tsx and store.ts are untouched.
- `construction/constructionForm.ts`: a contract item has a new `takeoffItemId` (old drafts open with it empty). For each linked
  item, the latest claim's cumulative quantity is compared with the measured quantity in exact thousandths. New findings:
  `claimed-more-than-measured`, `takeoff-item-missing`, `unit-differs-from-takeoff` (never converted),
  `measured-evidence-unavailable` (the drawing's measurements cannot count yet) and `measurements-not-counted`, each with a plain
  sentence in `constructionIssueText.ts`. The claim arithmetic itself is unchanged.
- `ConstructionDraftPanel.tsx`: each contract item has "Contract item measured by", a list of the project's takeoff items
  ("Pipe installed (m)") plus "Not linked to the project's takeoff"; once linked the unit comes from the takeoff item.
  `ConstructionDraftResult.tsx` adds a table: item, takeoff item, unit, claimed to date (claim n), measured now, counted
  measurements, not counted.
- Tests: 7 new tests in the existing `construction/constructionClaimsForm.test.ts` (16 in the file), one assertion updated in
  `constructionForm.test.ts` for the new `takeoff` field. No new test file.

## Tests first and red

- Written before the code: 6 of the new tests failed (`unit/unit-red-before-fix.txt`: 9 pass, 6 fail).
- Breaking the fix on purpose (the over-claim comparison disabled, `claimedMilli > measuredMilli && false`): 3 fail
  (`unit/unit-red-fix-broken.txt`). Restored: 16 of 16 pass (`unit/unit-green.txt`).

## Browser journey (`browser/f13-claims-measured.mjs`)

Installed Chrome, headless, a fresh on-disk profile per run, desktop 1280x800 and tablet 834x1112. Pointer events on the drawing
(`page.mouse`, trusted), locator clicks, typing and native select choice for the forms. Dev server 127.0.0.1:8137 from this clone
at `6b7636b2` (evidence `source.commit`, `srcChanges` empty).

Fixture: the synthetic T-11 room drawing already in the repository
(`proof/growth/2026-10-22-t11-stock-lengths-packs/fixture/Synthetic-T11-Room.pdf`, a 400 pt scale bar marked 10 m and a 400 x
300 pt room), opened through Open drawing. No customer plan, address or image.

1. Takeoff: pick the two ends of the scale bar, enter 10 m, Lock scale. Name a takeoff item "Pipe installed" (length). Trace a
   Run along the top wall and assign it to Pipe installed. Run 01 shows 10.00 m.
2. Estimate > Industry worksheets > Construction > Progress claims: the note says a contract item can be measured by one of the 1
   takeoff item in the project, on Synthetic-T11-Room.pdf. Contract item PIPE, "Contract item measured by" = "Pipe installed (m)"
   (the unit field is replaced by "Unit m, from the linked takeoff item."), contract quantity 40, rate 12.50. Claim 1 to
   2026-09-30, claim 2 to 2026-10-31; cumulative 6 m then 12 m.
3. Calculate: claim 1 this claim 75.00, cumulative 75.00; claim 2 this claim 75.00, cumulative 150.00; the measured table reads
   PIPE, Pipe installed, m, 12 (claim 2), 10, 1, 0; and "Claim 2 claims 12 m of item PIPE to date, more than the 10 m measured
   for takeoff item Pipe installed in the project's takeoff."
4. Takeoff: trace a second Run along the right wall and assign it to Pipe installed (Run 02 shows 7.50 m).
5. Back in the worksheet, nothing retyped, Calculate: measured now 17.5 from 2 counted measurements, and "No issues reported by
   this check."
6. Reload: PIPE is still linked to Pipe installed and the table is the same.

Result `browser/f13-claims-measured.json`: **PASS**, 5 checks and 6 captures at each size, 0 browser errors.

### Expected red

The same journey with the comparison disabled (`browser/f13-claims-measured-expected-red.json`, captures under
`runs-f13-claims-measured-expected-red/`): **FAIL** at step 3 on desktop, as it should: the table showed 12 claimed against 10
measured but the worksheet said "No issues reported by this check." (The red run stops at its first failure.)

### Captures (all read)

`runs/desktop-1280x800/` and `runs/tablet-834x1112/`:

- `01-takeoff-top-wall.png`: the room drawing with the scale locked and Run 01 along the top wall, 10.00 m (desktop shows the
  locked scale "1 unit = 0.025 m" and Trace details gross 10.00 m, net 10.00 m).
- `02-contract-item-linked.png`: PIPE with "Pipe installed (m)" chosen and "Unit m, from the linked takeoff item."
- `03-over-claim.png`: both claim tables, the measured table (12 claimed, 10 measured) and the over-claim sentence.
- `04-takeoff-right-wall.png`: Run 02 along the right wall, 7.50 m, beside Run 01 10.00 m.
- `05-within-measured.png`: measured now 17.5 from 2 counted measurements; no issues.
- `06-after-reload.png`: the same after a reload.

No overflow or clipped control seen at either size.

## Numbers checked by hand

- Scale: 400 pt = 10 m, so 0.025 m per point (the app shows "1 unit = 0.025 m").
- Top wall 400 pt = 10 m; right wall 300 pt = 7.5 m; together 17.5 m. Matches 10, then 17.5.
- Claim 1: 6 m x 12.50 = 75.00. Claim 2 cumulative: 12 m x 12.50 = 150.00; this claim 150.00 - 75.00 = 75.00.
- Complete: 6 / 40 = 15%, 12 / 40 = 30%.
- 12 m claimed > 10 m measured: reported. 12 m <= 17.5 m: not reported.

## Gates on `6b7636b2`

- `node scripts/run-src-tests.mjs`: 5066 tests, 5065 pass, 0 fail, 1 skipped.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.
- Planning suites (assessment, audit-crosswalk, audit-reference-lock, evidence-paths, industry-work coordination): 34 pass, 0 fail.
- `node scripts/proof-expiry.mjs --register`: 44 ticked rows current, 0 expired; 15 verified rows current.

## Limits (stated, not hidden)

- The measured evidence is the takeoff as the Takeoff screen counts it, which is the active drawing's. A takeoff item measured
  across several drawings or issues is not summed across them.
- "Installed" is what the person measured: the check compares a claim with the takeoff item they link (for example one whose runs
  mark the installed work). Nothing inspects the site.
- Contract quantities, rates and claims are typed; amounts are arithmetic over them, not an assessed or certified claim.
- No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.

## Proposed register wording (for the chief)

> - [ ] **F-13 Progress quantities and claims** - Claimed installed work reconciles verified measured evidence. State: partial
> (assessed 2026-10-29, w-field; Jev review pending). The construction worksheet's progress claims take contract items, rates and
> cumulative claims and give each claim's quantity and amount in exact cents (the difference of cumulative amounts), reporting
> over-contract, falling and unrestated items. A contract item is linked to one of the project's takeoff items by choosing it from
> a list, and the latest claim is checked in thousandths against what that item measures now, counted as the Takeoff screen counts
> it (locked scale on the verified source drawing, overlaps reviewed); an over-claim, a missing takeoff item, a unit mismatch
> (never converted), a drawing whose measurements cannot count yet and uncounted measurements are each said in a sentence. Proved at
> desktop 1280x800 and tablet 834x1112 with real pointer events on the drawing in headless Chrome, 0 browser errors, 12 captures
> read, with a green run and an expected-red run: 12 m claimed against 10 m measured is reported, and after a second wall is
> measured (17.5 m) nothing is. Remaining: the measured evidence is the active drawing's takeoff, not summed across drawings or
> issues; claims, contract quantities and rates are typed and nothing assesses or certifies a claim. No standard is encoded, no
> qualified review has been done and Jev review is pending; no production, native or hardware claim. Code commit `6b7636b2`.
> Code: `src/studio/industries/projectTakeoff.ts`; `src/studio/industries/projectRecords.ts`;
> `src/studio/industries/IndustryDraftWorkbench.tsx`; `src/studio/industries/construction/progressClaims.ts`;
> `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`;
> `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/construction/constructionClaimsForm.test.ts`.
> Proof: `proof/growth/2026-10-29-field-F-13/README.md`.

If the chief reads the acceptance as met for one drawing, the same text works as a tick with "State: verified" and the
"Remaining" sentence kept as a stated limit.
