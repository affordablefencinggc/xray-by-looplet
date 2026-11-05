# T-15 Cost code and classification binding: the whole acceptance sentence, proved at the integration tip (wk-t15, 2026-11-05)

Build worker wk-t15. Branch `feature/takeoff-t15-classification-guard`, from `origin/codex/automatic-live-plan-trace-20261017` at `8323ebc5184d881e698f32fd28787749622a5db7`. Every run below is on that commit, and every evidence record states `source.changes` empty before and after the run (the tree is clean outside this folder).

**No application source was changed.** The change this assignment asked for already exists in the tip, so building it again would have duplicated it. The work is a proof of the whole sentence, plus an honest reading of the register row. Jev review is pending: nothing here claims approval. Headless Chromium on a development server; no production, native or hardware claim.

## The decision, in short

Row text: "Every measured item maps to a user-definable classification hierarchy and reports with no unclassified residue."

1. **The removal gap is not real any more.** The register row still lists "the worksheet does not block removing a classification that takeoff items use" under Remaining, but the same row also carries the 2026-10-30 update saying it is closed. The update is right and the Remaining clause is stale:
   - commit `1b721b25` is an ancestor of the tip (`git merge-base --is-ancestor 1b721b25 HEAD` is true), merged in register wave 20 (`5960e7ebd`);
   - the code is in the tip: `src/studio/takeoffClassification.ts` (`classificationUse`), `src/studio/industries/IndustryDraftWorkbench.tsx` (the memo that passes it), `src/studio/industries/quantity-surveying/QuantityDraftPanel.tsx` (Remove is disabled when `inUse(node.key).length > 0`, and a sentence names the items);
   - the existing unit tests for it pass at the tip (see Gates);
   - and a real click journey at the tip (below) is refused, at both sizes, in a plain sentence naming the items.

   I could not reproduce the gap by clicking. I reproduced the OLD behaviour only by breaking the guard on purpose (red run `use-map-empty`, see "What the gap looked like"). Because nothing needed fixing there was no unit test to write red first: the guard's own suites (`takeoffClassification.test.ts`, `QuantityReportView.test.ts`) were already red-then-green in `proof/growth/2026-10-30-t15-classification-in-use/`.
2. **"One classification per item" is not a gap in the sentence.** The sentence says each measured item maps to the hierarchy; one node per item does that, with a roll-up that cannot double count. A second classification per item would change the roll-up rule and needs an owner decision (it was an OWNER-QUESTION in `proof/growth/2026-10-29-t15-classification/README.md`, defaulted to one). Not built, not claimed.
3. **"No benchmarking or revision comparison by classification" is not in the sentence either.** The sentence is about mapping and residue. The register's older prose gives benchmarking and revision comparison as the PURPOSE of the binding ("so an estimate can be reported, benchmarked and compared between revisions"); that is a separate feature. Not built, not claimed.
4. **The whole sentence is demonstrated at the tip**, at desktop 1280x800 and tablet 834x1112, with real clicks, as far as the Limits below say. Details and the proposed register wording are at the end.

## What I ran

All under `browser/`. Dev server on port 8124 (my own; started and stopped by me, identity-checked: wrapper 68028, cmd 69540, vite 68268, created 2026-11-05 20:21:14-15 +10:00). Harness `browser/t15-whole-sentence.mjs` (sha256 recorded in every record), independent XLSX reader `browser/read-xlsx.py` (openpyxl), extra walk `browser/t15-self-walk.mjs`.

**Setup (not the behaviour under test).** The synthetic SC10 job from the E-08/E-09 package is seeded (a calibrated 5 m run and a 4 m run on a synthetic SVG source) and its seeded worksheet removed. Two more synthetic runs (2.5 m and 3 m) are added to the job in the page, cloned from the seeded run, so there are four measured runs. (My first attempt used assembly names the job schema does not allow, the app refused to save, and the run stopped at "project failed validation": a setup mistake of mine, fixed, not an app defect.)

**Under test, with real clicks and key presses** (`browser/green.json`, 34 checks per size):

| Step | Checks |
|---|---|
| Takeoff with five items and no hierarchy yet | c01 says where to define one |
| Worksheet: six classifications to three depths (B; B.2 and B.3 under B; B.2.1 under B.2; C; C.1 under C) typed in | c02 stored as typed; c03 only childless nodes are removable before anything is classified |
| Takeoff: four loose runs, nothing assigned | c04 "4 measurements belong to no item (14.50 m)" |
| Three runs assigned to items | c05 residue names the three unclassified items with quantities and the loose 3 m run |
| Exports while residue is open | c06 summary and evidence CSV rows all read "(unclassified)" |
| Classify External wall under B.2.1 (depth 3), Partition under B.3, Lintel under B.2 | c07 only the loose run is left; c08 roll-up 11.50 m at B, 7.50 m at B.2, 5.00 m at B.2.1, 4.00 m at B.3 |
| Loose run to a new item Plinth, classified at the top level B | c09 "Every measured quantity is classified: 4 of 4 measured items, no unclassified residue."; c11 an unmeasured, unclassified item (Skirting) is not residue; then Skirting is classified under B.3; c10 roll-up B 14.50 m |
| Four exports at zero residue: summary CSV, evidence CSV, summary XLSX, evidence XLSX | c12-c15 every row about an item carries its code and full path, and no row reads "(unclassified)" |
| Worksheet: try to remove used classifications | g1 Remove disabled for B, B.2, B.2.1, B.3 and offered for unused C.1; g1 each row names its items ("Takeoff items Partition and Skirting use this classification. Reclassify them in Takeoff > Takeoff items before removing it."); g1 the sentences agree with the items read back from the store (names, singular or plural); g2 a forced press on the refused buttons removes nothing and the items are unchanged |
| Remove what no item uses | c17 C.1 then C removed with their own buttons; c18 roll-up and residue unchanged |
| Reload | r1 items keep their classification; r2 roll-up and "no unclassified residue" unchanged; r3 summary CSV the same; g3 the refusal and its sentences are still there |
| Move an item | g4 External wall moved from B.2.1 to B.2: B.2.1 is now removable and B.2 names "External wall and Lintel"; m2 B.2.1 removed; m3 roll-up and residue right |
| Fallback: a classification vanishes behind the guard (stored worksheet changed elsewhere, then "Read the worksheet again") | f1 Partition is counted as residue and says "Classified as ... which is no longer in the worksheet", B rolls up 10.50 m; f2 putting the worksheet back clears it |
| Self-walk | s1 a blank classification is listed but cannot be chosen; s2 ten items on one node are all named in the refusal, no sideways overflow at either size |

Green: **PASS at both sizes** (desktop 34 of 34, tablet 34 of 34), 0 browser errors, source clean. Console log: `logs/green.log`.

**Independent readers.** The exports were parsed by my own CSV parser in the harness and, separately, by hand with Python's `csv` module for the zero-residue summary and evidence files (`exports-green/desktop-1280x800/zero-*.csv`); the two XLSX files were read by openpyxl, not by the app's writer. Every row about an item carries the right code and path; the loose measurement row reads "(unclassified)" while it is loose and no row does at zero residue. The Skirting row (unmeasured, classified) carries B.3 as well.

**Expected-red runs** (`browser/expect-red-<variant>.json`, logs `logs/red-<variant>.log`). Each applies ONE deliberate break to the source, runs the whole journey at both sizes, requires EXACTLY the named checks to fail (any other failing check, or a run that stopped early, fails the confirmation), then restores the source byte for byte (SHA-256 of each file before and after, and `git diff -- src` empty). Because the guard has four layers in series (the use list, the host that passes it, the button, the sentence), each layer is broken on its own.

| Break (one layer) | Where | Checks that must fail (and did, at both sizes) | Passed / total per size | Source restored |
|---|---|---|---|---|
| use-map-empty | takeoffClassification.ts: classificationUse counts no item as using a node | g1-remove-refused-for-used-leaf-nodes, g1-refusal-names-the-items, g1-sentence-count-matches-the-stored-items, g2-a-forced-press-removes-nothing, g3-after-reload-remove-refused, g3-after-reload-refusal-names-the-items, g4-after-a-move-remove-refused, g4-after-a-move-refusal-names-the-items, s2-ten-items-on-one-node-all-named | 25/34 and 25/34 | byte for byte |
| host-passes-nothing | IndustryDraftWorkbench.tsx: the host hands the worksheet an empty list of used classifications | g1-remove-refused-for-used-leaf-nodes, g1-refusal-names-the-items, g1-sentence-count-matches-the-stored-items, g2-a-forced-press-removes-nothing, g3-after-reload-remove-refused, g3-after-reload-refusal-names-the-items, g4-after-a-move-remove-refused, g4-after-a-move-refusal-names-the-items, s2-ten-items-on-one-node-all-named | 25/34 and 25/34 | byte for byte |
| panel-ignores-use | QuantityDraftPanel.tsx: the Remove button is no longer disabled for a node takeoff items use (the sentence is still drawn) | g1-remove-refused-for-used-leaf-nodes, g2-a-forced-press-removes-nothing, g3-after-reload-remove-refused, g4-after-a-move-remove-refused, s2-ten-items-on-one-node-all-named | 29/34 and 29/34 | byte for byte |
| panel-no-sentence | QuantityDraftPanel.tsx: the refusal sentence is not drawn (the button is still disabled) | g1-refusal-names-the-items, g1-sentence-count-matches-the-stored-items, g3-after-reload-refusal-names-the-items, g4-after-a-move-refusal-names-the-items, s2-ten-items-on-one-node-all-named | 29/34 and 29/34 | byte for byte |
| sentence-first-name-only | QuantityDraftPanel.tsx: the refusal sentence names only the first item, so the count it implies is wrong | g1-refusal-names-the-items, g1-sentence-count-matches-the-stored-items, g3-after-reload-refusal-names-the-items, g4-after-a-move-refusal-names-the-items, s2-ten-items-on-one-node-all-named | 29/34 and 29/34 | byte for byte |
| loose-runs-not-in-residue | takeoffClassification.ts: measurements assigned to no item are left out of the residue sentence | c04-loose-runs-reported-before-any-assignment, c05-residue-names-unclassified-items-and-the-loose-run, c07-three-classified-leaves-only-the-loose-run | 31/34 and 31/34 | byte for byte |
| complete-ignores-loose-runs | takeoffClassification.ts: the report says 'complete' while a measurement still belongs to no item | c01-no-hierarchy-says-where-to-define-one, c04-loose-runs-reported-before-any-assignment, c07-three-classified-leaves-only-the-loose-run | 31/34 and 31/34 | byte for byte |
| csv-cells-blank | takeoffClassification.ts: classificationCells writes '(unclassified)' for every row, classified or not | c12-summary-csv-code-and-path-on-every-row, c13-evidence-csv-code-and-path-on-every-row, c14-summary-xlsx-code-and-path-on-every-row, c15-evidence-xlsx-code-and-path-on-every-row, r3-summary-csv-after-reload | 29/34 and 29/34 | byte for byte |
| rollup-own-node-only | takeoffClassification.ts: a quantity is added to its own node only, not to the levels above it | c08-roll-up-through-three-depths, c10-roll-up-with-no-residue, c18-roll-up-after-removing-unused-nodes, r2-residue-and-roll-up-after-reload, m3-residue-and-roll-up-after-the-move, f1-node-gone-elsewhere-is-counted-as-residue | 28/34 and 28/34 | byte for byte |

All nine: both sizes, exactly the named checks failed, no run stopped early, 0 browser errors, source restored byte for byte, `git diff -- src` empty afterwards. The green record and the nine red records carry the same harness hash.

## What the gap looked like (red run `use-map-empty`)

With the use list broken, the worksheet offers Remove for B.2.1 and B.3, and a forced press removes them (that is check g2 failing). The harness then opens Takeoff and records what the person would see (`runs-expect-red-use-map-empty/*/98-what-removal-did.png`, and the `what-removal-did` observation in `browser/expect-red-use-map-empty.json`):

- the residue line becomes "Unclassified residue: 2 measured items are not classified (External wall, 5.00 m; Partition, 4.00 m), and 0 measurements belong to no item. 2 of 4 measured items are classified.";
- the roll-up table loses B.2.1 and B.3, and B drops from 14.50 m to 5.50 m;
- External wall and Partition each read "Classified as <path>, which is no longer in the worksheet".

So even without the guard nothing was silently dropped (the report counted the orphaned items as residue and said why), but the person lost two classifications and had to redo them. The guard stops that at the source. The harness puts the worksheet back after recording this so the later checks stay independent.

## Self-walk (empty, duplicate, huge, reload)

- **Empty.** No hierarchy yet (c01); items present and four loose runs but nothing assigned (c04); an item with no measurement and no classification is not residue (c11); a blank classification is listed but cannot be chosen (s1).
- **Blank code on a used classification** (`browser/self-walk.json`, 5 of 5 per size): blanking the code of a classification Wall one uses leaves its Remove refused, and the takeoff counts Wall one as residue with the reason "Classified as X.1 Twin, which cannot be used: This classification has no code or label yet." The worksheet allows the edit; the report does not hide it.
- **Duplicate.** Item names: the takeoff itself refuses a second item with the same name (`takeoffItems.ts:1044`, read in code, not run). Two classifications with the same code and label (self-walk d1-d3): the takeoff keeps one row each with its own item and quantity (5.00 m and 4.00 m, sum 9.00 m, no residue), the refusal for each names its own item, but the code and path cells in the exports are identical for the two ("X.1", "X.1 Twin"), so an export cannot tell the twins apart. Reported, not changed.
- **Huge.** Ten items on one classification (s2): the refusal names all ten, wraps, and does not overflow the page at either size (right edge 564 of 1280 on desktop, 780 of 834 on tablet).
- **Reload.** r1-r3 and g3 above; the stored worksheet and the items both survive.

## What I read myself

Opened and read, final files, both sizes:
- `runs-green/desktop-1280x800/` 01 residue before (the residue sentence fully visible, three items and the loose run, empty roll-up), 02 no residue (B 14.50 m, B.2 7.50 m, B.2.1 5.00 m, B.3 4.00 m), 03 Remove refused (greyed buttons, "Takeoff item External wall uses ...", "Takeoff items Partition and Skirting use ..."), 04 after the reload (same sentence and table, C and C.1 gone), 05 worksheet after the reload (same refusals), 06 node gone elsewhere (Partition counted as residue, B 10.50 m), 07 ten items on one node (the ten-name sentence, fully visible, wrapped inside the column);
- `runs-green/tablet-834x1112/` 01 to 07, the same seven views at tablet width (sentences wrap at full width, nothing clipped);
- red: `runs-expect-red-use-map-empty/tablet-834x1112/98-what-removal-did.png` (B.2.1 and B.3 gone from the table, B at 5.50 m, "2 measured items are not classified (External wall, 5.00 m; Partition, 4.00 m)");
- self-walk: `runs-self-walk/desktop-1280x800/01-twin-codes-takeoff.png` (two "X.1 Twin" rows, 5.00 m and 4.00 m, complete) and `runs-self-walk/tablet-834x1112/02-blank-code-takeoff.png` (the blank-code row with "This classification has no code or label yet.", Wall one counted as residue);
- the first run's `99-state-at-the-failure.png` (the "project failed validation" banner) taught me about my setup mistake; it is not kept.

Captures not listed here are the same views in the other red runs. I relied on their evidence JSON (the failing and passing check ids and their recorded text), not on opening each of them. All captures are also filed in the screenshot library under `T/T-15/2026-11-05/` (`whole-sentence-`, `self-walk-` and `red-<variant>-` labels; 61 distinct files, byte-identical ones skipped by the filer).

## What I relied on

- The stored job read back through the app's own store module in the page (`useStudio.getState().job.takeoffItems`) for what each item is classified under, and `localStorage` for the worksheet record the takeoff reads.
- On-screen text read with `innerText` (the residue sentence, the roll-up cells, the refusal sentences), not only pixels.
- The independent CSV and XLSX readers described above.
- The existing unit suites for the guard and the classification report.
- Code reading for the three statements marked "read in code, not run": duplicate item names refused; the worksheet's own Calculate report keeps unclassified totals (`classification.ts:126-127`); the wording when items exist but nothing is measured.

## Gates

- Existing guard and report suites at the tip, no source change: `node --experimental-strip-types --test src/studio/takeoffClassification.test.ts src/studio/industries/quantity-surveying/QuantityReportView.test.ts src/studio/TakeoffItemsView.test.ts src/studio/takeoffItems.test.ts src/studio/i09TabularExports.test.ts`: 102 tests, 102 pass, 0 fail (`logs/unit-at-tip.txt`).
- `npx tsc --noEmit`: exit 0 (`logs/tsc.txt`).
- `node scripts/proof-expiry.mjs --register` before my commit: 66 ticked rows outside the pricing package, 66 current, 0 expired; 24 verified pricing rows, 24 current (`logs/proof-expiry-before-commit.txt`). After the commit: see "Rows that expire".
- The full `node scripts/run-src-tests.mjs` and `npm run build` were not run: no source changed.

## What I changed

Nothing under `src/`. Added: this folder only (README, `browser/` harnesses and evidence JSON, `runs-*` captures, `exports-*` downloads from the synthetic job, `logs/`). No new test suite, so nothing for the chief to add to `scripts/src-test-files.json`. The only temporary source edits were the deliberate breaks of the red runs, each restored byte for byte.

## Rows that expire

None. No file a ticked row lists was edited; this delivery adds files only under `proof/growth/2026-11-05-t15-classification/`. `node scripts/proof-expiry.mjs --register` at the tip before the commit: 66 ticked rows outside the pricing package, 66 current, 0 expired; 24 verified pricing rows, 24 current (`logs/proof-expiry-before-commit.txt`). I ran the same command again immediately after committing and the summary lines were identical (checked; any difference would have been corrected in a follow-up commit).

## Limits

- **Renaming or moving a classification that items use is still allowed** (the takeoff reads the node live); blanking its code is also allowed and is then reported as residue with the reason (self-walk). Only removal is refused.
- **Restoring a cost-plan package replaces the whole worksheet**, including its classifications, and is not guarded; I did not click through a package restore. Items it orphans would be counted as residue with the reason, which is the same path as check f1 (there reproduced by editing the stored worksheet, not through the restore button).
- **One window.** The refusal list comes from the takeoff items of the project open in this window. A worksheet edited in another window shows in the takeoff when this window re-reads it (on opening, on focus, or the "Read the worksheet again" button, which f1 and f2 use). Two-window behaviour is the B-12 territory and is not proved here.
- **With no hierarchy defined**, the Classification section gives the message about where to define one and does not list the residue (c01); that is by design.
- **The refusal names the items instead of giving a bare count.** A count is implied (one name, or "A and B", or a list of ten), and g1's cross-check compares names and singular or plural against the stored items. A node with children that is also greyed for that reason (C in capture 03) shows its reason only as a tooltip, not as a sentence; that is the worksheet's older rule and is not part of this row.
- **Synthetic fixtures only; headless Chromium; development server.** No production, native or hardware claim. Jev review is pending.
- The extra runs, the setup and the exports are a synthetic job (SC10), no customer data.
- The SHA-256 values in the evidence JSON (`exports` per run) are of the bytes the browser downloaded. The CSV copies under `exports-*` went through git, which may turn their CRLF line endings into LF on some checkouts (git warned at commit), so hash a copy only after allowing for that; the XLSX files are binary and unaffected.

## Observations (not fixed)

1. Register text: T-15's "Remaining:" still lists the removal gap; it should go.
2. Two classifications can share a code and label; the exports cannot tell them apart (self-walk). The worksheet's own Calculate refuses duplicate codes (`classification.ts:73`, read in code).
3. When items exist but nothing is measured and nothing is loose, the code builds "Unclassified residue: 0 measured items are not classified, and 0 measurements belong to no item. 0 of 0 measured items are classified." in the warning style (read in code, `TakeoffItemsView.tsx`, not run); "Nothing measured yet" only appears when there are no items either.
4. A greyed Remove for a node that has children gives its reason only in a tooltip.

## Proposed register wording

The whole acceptance sentence is demonstrated at the tip, so I propose the chief may tick T-15. It is the chief's call; Jev review is pending and nothing here claims approval.

Replace the row's state and "Remaining:" with:

"State: verified (re-assessed 2026-11-05, wk-t15, on integration `8323ebc51`; Jev review pending). Takeoff items are classified against the project's own Quantity classification worksheet (one user-defined hierarchy: code, label and parent, any depth); the takeoff keeps only the node, so there is no second hierarchy. The takeoff shows each classification's own quantity and its roll-up through every level, and states the residue (measured items not classified and measurements assigned to no item) until it is zero. The summary and evidence exports, CSV and XLSX, carry each row's classification code and full path, and read "(unclassified)" for residue. The Quantity classification worksheet refuses to remove a classification that takeoff items use and names the items. At desktop 1280x800 and tablet 834x1112 with real clicks: a six-classification, three-depth hierarchy; the residue goes from three items and one loose run to none; B rolls up 14.50 m; all four exports read back with Python csv and openpyxl; the same after a reload; 34 checks at each size, nine expected-red runs, each failing exactly its named checks. Code commits `9d92825e4`, `a5f7a9701`, `1b721b25`. Proof: `proof/growth/2026-11-05-t15-classification/README.md`. Not claimed: more than one classification per item (by design; needs an owner decision), benchmarking or revision comparison by classification (a separate feature, not in the acceptance sentence), a guard on restoring a cost-plan package, production, native or hardware use."

If the chief prefers to keep T-15 partial, the minimum correction is to delete "the worksheet does not block removing a classification that takeoff items use" from Remaining, because the same row already says it is closed.

Pin: Code commit `8323ebc5184d881e698f32fd28787749622a5db7`. Code: `src/studio/takeoffClassification.ts`; `src/studio/takeoffClassification.css`; `src/studio/TakeoffItemsPanel.tsx`; `src/studio/TakeoffItemsView.tsx`; `src/studio/takeoffItems.ts`; `src/studio/domain.ts`; `src/studio/store.ts`; `src/studio/tabularXlsx.ts`; `src/studio/industries/IndustryDraftWorkbench.tsx`; `src/studio/industries/IndustryDraftHost.tsx`; `src/studio/industries/draftPanel.ts`; `src/studio/industries/quantity-surveying/QuantityDraftPanel.tsx`. Re-proof: proof/growth/2026-11-05-t15-classification/README.md.
