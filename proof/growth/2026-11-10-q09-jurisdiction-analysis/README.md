# Q-09 Jurisdiction and edition register: "Every compliance claim identifies applicable published criteria." Analysis: a whole-product claim scan, what the guard really covers, a rendered-text crawl of the nine worksheets, expected-red runs (wk-r14, 2026-11-10)

PROOF AND ANALYSIS ONLY. No source, register, manifest, package.json or older harness was edited; the thirteen temporary source changes (ten planted claims, three breaks) were restored byte for byte (blob hashes in `tests/plant-claims.json` and `browser-new/q09-breaks-result.json`) and never committed.
Branch `feature/proof-q09-1110` in my clone `C:/repos/xray-engine-w-services`, from integration tip `7a1a75860`, merged with `f19b975e3` before the delivery (that merge changed only CSS and a contrast test; the journey was run again on the merged tree: `browser-new/q09-rendered-claims-merged-tip.json`, 10 of 10 checks, and the fire suite 18 of 18). Dev server 127.0.0.1:8121, headless Chromium, desktop 1280x800 and tablet 834x1112 (phone 390x844 a look only), real clicks, one browser job at a time. No clone, no install.

## 1. Short answer

- The row stays **partial**, with its own boundary confirmed by measurement and sharpened in three places.
- **No compliance claim is made, anywhere I looked.** Source: 1,635 files scanned; 55 sentences outside tests use a compliance, certification or conformance word; 23 are not negated in the same sentence; I read each one (`tests/classify-scan-rows.json`): 10 items of exclusions lists, 2 "needs a licensed person to certify" entries, 2 sentences negated on the previous line, 1 statement of the user's legal duty, 1 PDF-format phrase, 1 catalogue name, 5 admin-feature lines in a static mind-map page, 1 licence text; **0 positive claims about what the product's output meets**. Screen: with real clicks, all nine Industry worksheets and the Takeoff, Design, Checks and Drawings screens were read as rendered (about 1,250 sentences per size): none claims compliance, certification or conformance outside a negation or exclusion.
- **The guard sees much less than the register's "boundary" suggests.** `fireForm.test.ts` reads the top-level source files of four worksheet folders (hvac 20, plumbing 18, fire 7, structural 11: 56 files) for a short word list. Ten claims planted one at a time (section 3): only one is seen, the one in a file it reads that uses a word on its list; the same sentence in roofing, electrical, construction, residential building, quantity surveying, or the architect folder is not seen, and neither are "in accordance with AS 4254", "meets AS 4254" or "follows AS 2118.1" in a file it reads.
- **There is no register, and the criteria the product does name are named unevenly** (section 4): of nine worksheets only two name any published criterion on screen. **Residential building** names the Queensland WHS Act and Regulation 2011 and the Excavation Work Code of Practice 2021 under a heading "Queensland only ... reviewed 20 Oct 2026". **Roofing** names AS 4055 and AS 1170.2 ("AS 4055 Wind Classification", "Fastener & Fixing Schedule (AS 4055 / AS 1170.2)", "AS 4055 wind uplift fixings") with **no edition and no jurisdiction anywhere**, beside computed screw densities; the CSV transmittal the app copies prints "Wind Classification: N2 (AS 4055)" and "--- FASTENER SCHEDULE (AS 1170.2) ---" the same way, and the sealed JSON deliverable carries `windClassification: "N2"` and names no standard at all, so a recipient cannot tell which criteria "N2" refers to. The other seven worksheets name none.

## 2. The source scan, read by a person

`tests/scan-claims.mjs` (plain regexes written in the file) over `src`, `engine/python/xray` and `public`: 1,635 files; 155 sentences with a claim word or a named standard (125 outside tests); `tests/scan-claims.out.txt` and `.json`. `tests/classify-scan-rows.mjs` carries my reading of the 23 un-negated claim-word sentences (the table above). Sentences that name a standard or code (70, in 24 files, outside tests): 36 in the NCC library and assistant text, 10 in roofing (AS 4055, AS 1170.2, AS 1562.1), 8 saying a framing lintel is NOT checked against AS 1684, 8 file formats and syntax (ISO 10303, ISO 32000, ISO 8601), 7 in public catalogue text, 1 residential. This is a regex scan with a human reading of the claim-word hits only; it can miss a claim worded with none of its words.

## 3. What the guard covers: ten planted claims (predictions committed first: `tests/predictions-plants.json`)

The guard is the test "Q-09: no service worksheet claims compliance, certification or conformance" in `src/studio/industries/fire/fireForm.test.ts` (the fire suite passes 18 of 18 on the tip; the guard passes). `tests/plant-claims.mjs` appends ONE sentence to ONE source file as a `//` comment, runs the guard, restores the file and compares the git blob hash.

| Plant | Guard |
|---|---|
| "This sprinkler layout complies with the standard." in `fire/firePolicy.ts` (a folder it reads) | **RED**, naming `fire/firePolicy.ts` and the sentence |
| the same sentence in `roofing/flashingSchedules.ts` | green |
| ... in `electrical/cableSizing.ts` | green |
| ... in `construction/constructionIssueText.ts` | green |
| ... in `residential-building/ResidentialBuildingDraftPanel.tsx` (a file that renders on screen) | green |
| ... in `architect/alterationSchedules.ts` | green |
| ... in `quantity-surveying/classification.ts` | green |
| "This duct layout is in accordance with AS 4254." in `hvac/ductMaterialBasis.ts` (a folder it reads) | green |
| "This duct sizing meets AS 4254." in the same file | green |
| "Sprinkler design follows AS 2118.1." in `fire/firePolicy.ts` | green |

Ten of ten as predicted (`tests/plant-claims.out.txt`: ALL AS PREDICTED, ALL RESTORED). Reasons, from the test's own source: it reads `readdirSync` of four folders (non-recursive), its word list is `compl(y|ies|iant|iance)`, `certif...`, `conform...`, "meets the requirements", "approved for", and nothing checks that a named standard carries an edition and jurisdiction outside the fire design basis (H-09, tested elsewhere in the file). Worksheet folders not read hold 108 source files (roofing 14, electrical 43, construction 20, residential building 8, quantity surveying 23), and nothing outside `src/studio/industries` is read.

## 4. The rendered-text journey: `browser-new/q09-rendered-claims-journey.mjs`

Per size 5 checks, **10 of 10 green at desktop and tablet** (`browser-new/q09-rendered-claims-green.json`), 5 observations per size; phone look: the same 10, 0 notes. Texts as rendered are in `texts/green/` (one file per worksheet and screen and size); the roofing CSV the app copies to the clipboard and the sealed JSON it downloads are in `downloads/green/`.
- Checks: all nine worksheets opened and showed text (closed disclosures inside them opened by real clicks first); no worksheet sentence claims compliance, certification or conformance outside a negation or exclusion (13 sentences name a criterion; 1,244 sentences read at desktop, 1,252 at tablet); the residential worksheet shows Queensland, "reviewed 20 Oct 2026", the Excavation Work Code of Practice 2021 and WHS Regulation 2011 together; no main screen claims anything; no browser errors.
- One sentence the classifier flags is read by me as not a claim about the product's output: "Under WHS Act 2011 s26A, a PCBU must comply with an approved code or manage work hazards ... equivalent or higher health-and-safety standard." It states the legal duty of the person using the draft. It is listed in `REVIEWED_NOT_CLAIMS` in the journey and reported as an observation.
- Observation, per worksheet (the table is the same at both sizes): sentences naming a criterion and, of those, how many state neither an edition nor a jurisdiction in the same sentence and are not negated: roofing 3 of 3; residential building 10, 7 (its Queensland heading and section titles carry the jurisdiction and date for the section); hvac, quantity surveying, plumbing, construction, fire, structural, electrical: none name a criterion in the state the journey reaches them (the fire worksheet's basis line "Worked to <standard>, <edition>, <jurisdiction>" appears only once a basis is entered; the H-09 journey covers it and I did not re-run it).
- Roofing exports: `the app's own "Export CSV Transmittal" button` puts 1,124 characters on the clipboard with two lines naming a standard (`Wind Classification: N2 (AS 4055),Substrate: timber-softwood` and `--- FASTENER SCHEDULE (AS 1170.2) ---`), no edition year next to either; "Download Sealed Deliverable (.json)" gives a 1,990 byte file with `windClassification` "N2" and no standard named. Capture: `runs/green/tablet-834x1112-S2-roofing-flashing-fixings-panel.png` (the panel: "N2 (W33N) - Standard suburban non-cyclonic", "Fastener & Fixing Schedule (AS 4055 / AS 1170.2)", densities 5 and 7 screws/m2, effective average 5.3).
- Not opened on purpose: the Live assistant's NCC library drawer (the source says it checks ABCB's NCC 2022 edition page when it opens; I did not trigger a network request). The NCC library requires an edition to be typed before an upload (`Add NCC PDF` is disabled until `edition` is non-empty, NccLibraryPanel.tsx line 82; read from source, not run).
- I did not verify any standard's content or edition: whether AS 4055 N2 densities of 5 and 7 screws/m2 or the 1.5 edge multiplier come from AS 4055 / AS 1170.2, or from a supplier, is not something I can check; the question is which edition the product means and where the numbers come from (owner question 1).

## 5. Expected-red runs, both detectors side by side (predictions committed first: `browser-new/predictions-q09-breaks.json`)

`browser-new/run-breaks.mjs`: one exact-string change at a time, the guard test AND the rendered journey at both sizes, restore, blob compare (`browser-new/q09-breaks-result.json`, `.txt`).

| Break | Journey (desktop and tablet) | Guard | Result |
|---|---|---|---|
| R1 roofing panel subtitle gains "This fixing schedule complies with AS 4055." (rendered) | RED: "no worksheet shows a claim" (1 check, both sizes) | green | as predicted |
| R2 residential references gain "The excavation plan is in accordance with the Excavation Work Code of Practice 2021." (rendered; names an edition) | RED, the same check at both sizes | green | as predicted |
| R3 a source comment "This sprinkler layout complies with the standard." in `fire/firePolicy.ts` (not rendered) | green (0 red) | RED, naming file and sentence | as predicted |

The three break captures are not kept; `texts/break-R1-.../` and `texts/break-R2-.../` hold the rendered text that contains the planted sentence. R2 matters: a claim that names its criterion with an edition is still a claim, and today no detector other than this journey can see it.

## 6. What I opened and what I relied on

Opened (image): `runs/green/tablet-834x1112-S2-roofing-flashing-fixings-panel.png` (above); the earlier green run's desktop `S1-roofing-worksheet.png` (the roofing cutting settings, not the AS 4055 panel, which is why the panel capture was added). Not opened: the other captures. The rendered texts were read through the journey's classifier and the 13 criteria sentences and the one flagged sentence were read by me as text (`browser-new/q09-rendered-claims-green.json`); the other rendered sentences are unread beyond the classifier. Captures are filed in the screenshot library under Q/Q-09/2026-11-10.

## 7. Changes that would help (NOT built; each needs the chief's GO)

| Change | Files | Expiry cost |
|---|---|---|
| A new guard suite over ALL source (recursive, all of `src` and `engine/python/xray`), with a longer word list ("in accordance with", "meets AS", "deemed to satisfy", "satisfies", "passes") and the 23 reviewed sentences as an explicit allow-list; a second test that fails when a named standard appears in user-visible text without an edition and a jurisdiction | new test file(s) only; the rendered-text journey above can be turned into a real-click test when wanted | none (new files; the suite path goes to the chief for the manifest) |
| A one-place register of every criterion the product names (title, publisher, edition, jurisdiction, date reviewed, where used), used by the roofing panel, the CSV and the sealed JSON | a new module; `FlashingFixingsPanel.tsx`, `flashingSchedules.ts` (`scripts/who-lists.mjs`: named by no register row, free to edit as far as expiry goes) | none |
| Put the criteria and edition in the sealed roofing JSON next to `windClassification` | `flashingSchedules.ts` (the deliverable's schema and its seal hash change) | none by the register; a stored deliverable's hash would not match a newly sealed one |
| Remove the standard names from roofing until editions are decided | `FlashingFixingsPanel.tsx`, `flashingSchedules.ts` | none |

## 8. Owner questions (unnumbered, for the chief to number)

1. Roofing names AS 4055 and AS 1170.2 beside computed screw densities, in the panel, the CSV and (as "N2") the sealed JSON, with no edition and no jurisdiction: which editions does the product mean and where do the numbers come from (the standard or a supplier table)? Or should the roofing worksheet drop the standard names until that is decided, as the fire worksheet counts a standard only with its edition and jurisdiction?
2. Build a one-place register of every published criterion the product names (title, publisher, edition, jurisdiction, review date, where it is used), with a test that nothing user-visible names a criterion outside it? Is it limited to what the product itself names, or does it cover user-supplied references too (the NCC library takes an edition per upload)?
3. Widen the claim guard to the whole product, with a longer word list and a rule that a named standard needs an edition and jurisdiction (a new suite, not an edit to `fireForm.test.ts`)? Today nine of ten planted claims go unseen.
4. The sealed roofing JSON carries `windClassification: "N2"` with no standard named. Should the deliverable carry its criteria (a schema change; the seal hash changes)?

## 9. Limits

Development server, headless Chromium, desktop and tablet (phone look only), the empty-project state of each worksheet (a worksheet with data entered may print more, for example the fire basis line); regex classifiers I wrote, with a human reading of the claim-word hits and of the 13 criteria sentences; the Live assistant and NCC library not opened; no standard's content checked. The guard test and the register row's own text are as of this tip. No production, native or hardware claim. Jev review is pending and this is not an approval.

Pin: Code commit `61d131b8661bdbb2193ecb5137618c0d6e1da96f`. Code: `src/studio/industries/fire/fireForm.test.ts`. Re-proof: proof/growth/2026-11-10-q09-jurisdiction-analysis/README.md.
