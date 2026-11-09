# Q-09 a whole-product compliance-claim guard (chief GO 2026-11-10, TEST ONLY): new suite, red-before on the ten planted claims, the allow-list proved complete (wk-r14, 2026-11-10)

TEST ONLY. One new file under `src` and nothing else: **`src/studio/wholeProductClaimGuard.test.ts`**. No product behaviour changed; `fireForm.test.ts` is not edited; the register, manifest, package.json and older harnesses are not edited. The plants and breaks below were temporary edits, restored by git blob hash and never committed.
Branch `feature/test-q09-claim-guard-1110` in my clone `C:/repos/xray-engine-w-services`, from integration tip `cc04ba830`. No browser was needed.

**NEW SUITE PATH FOR YOU TO REGISTER in `scripts/src-test-files.json` (I left the manifest alone): `src/studio/wholeProductClaimGuard.test.ts`** (4 tests). `node scripts/run-src-tests.mjs` refuses until it is listed (`tests/gate-run-src-tests-refuses-until-registered.log`).

## 1. What the suite does

- **Reads all product source, recursively**: every `.ts`, `.tsx` and `.py` file under `src` and `engine/python/xray` that is not a test (956 files; it asserts it read more than 800 and that the scan reaches `engine/python/xray`, the roofing worksheet and `src/lib`). The older guard read 56 top-level files in four folders.
- **A longer claim-word list** (whole words, case-insensitive): compl(y, ies, ying, ied, iant, iance); certif(y, ies, ied, ying, ication, icate, icates); conform(s, ed, ing, ance, ity); "in accordance with"; "in line with (the) AS/NCC/BCA/standard/code"; "meets (the) requirements/standard/code/AS/NCC/BCA"; "satisfy/satisfies/satisfied (the) ..."; "deemed to satisfy"; "follows (the) standard/code/AS/NCC/BCA"; "passes (the) standard/code/AS/NCC/BCA"; "approved for"; "up to code".
- **A hit is accepted only when**: its sentence is negated (no, not, nothing, never, nor, without, neither, cannot, unless, except, unverified, unchecked, n't; comment lines are joined into one sentence, so a negation on the previous comment line counts); or it is an item of an exclusions list (the nearest `exclusions: [` or `excluded: [` before it is not yet closed; the bare word "exclusions" no longer hides a claim, unlike the older guard); or it is on the reviewed allow-list (section 2).
- **An allow-list that cannot rot**: a second test fails if any allow-list entry no longer matches a sentence.
- **Named standards are REPORTED, not failed**: a third test lists, in the test diagnostics, the 49 source sentences that name a published criterion (AS ####, NCC, BCA, ISO, WHS Act ... Code of Practice) with neither an edition nor a jurisdiction in the same sentence and no negation, in 18 files. Roofing's AS 4055, AS 1170.2 and AS 1562.1 (9 sentences in `FlashingFixingsPanel.tsx` and `flashingSchedules.ts`) are the **listed pending exception** until the owner answers ROAD 205; the test fails only if a listed exception stops being true (so fixing roofing means deleting its entries). It never fails on a new named standard: that is the report's job.
- A synthetic-sentence test pins the recogniser: claims in comments and strings, "in accordance with AS 4254", "meets AS 4254", "follows AS 2118.1", "approved for", "conforms to NCC 2022" are flagged; "Nothing here certifies", "does not comply", a negation on the previous comment line, an exclusions list, `AdminCompliancePage` and "uniform" are not; a claim after a closed exclusions list is flagged; the line number of a claim is reported; "exclusions: certification of any plumbing standard" in a comment is flagged.

## 2. The allow-list: 8 sentences a person read and judged not to be a claim about what the product's output meets

| File | Sentence (part) | Why |
|---|---|---|
| `engine/python/xray/engine.py` | "returns a dict conforming to" | a code comment: the output dict conforms to the pack's data schema |
| `engine/python/xray/markup_writer.py` | "standards-compliant PDF viewer" | about the PDF file format, not a regulatory claim |
| `src/studio/ModelReviewControls.tsx` | "Approved for this review" | a model-view approval step inside a review, not a compliance statement |
| `src/studio/architect/ArchitectCadExchange.tsx` | "structural or regulatory certification is implied" | the end of a notice whose negation ("No") is on the previous JSX line |
| `src/studio/architect/alterationSchedules.ts` | "certified tip/recycling receipts require licensed cartage contractor" | an 'unknowns' entry: a licensed person must supply them |
| `src/studio/architect/alterationSchedules.ts` | "requires registered structural engineer certification" | an 'unknowns' entry: a registered engineer must certify |
| `src/studio/architect/layoutAi.ts` | "Design, egress, accessibility, structure and jurisdiction compliance require review" | a disclaimer: it says a person must review |
| `src/studio/industries/residential-building/ResidentialBuildingDraftPanel.tsx` | "a PCBU must comply with an approved code" | states the legal duty of the person using the draft (WHS Act 2011 s26A) |

Three of the eight (`engine.py`, `ModelReviewControls.tsx`, `layoutAi.ts`) are hits of the longer word list that the 23 sentences of the earlier analysis did not include; you may judge any of them differently.

## 3. The counts that prove the allow-list complete (and no larger than needed)

- Unplanted tree, with the allow-list applied: **956 files read; 8 claim-word sentences not negated and not in an exclusions list; 8 on the allow-list; 0 offenders; suite 4 of 4 green** (`tests/suite-run.log`).
- `tests/reconcile-reviewed-sentences.mjs` runs the suite once from a temporary copy with the allow-list never applied (the copy is deleted; `git status -- src` is empty afterwards): exactly **8 offenders**, each on the real allow-list, and each allow-list entry matches an offender: "offenders not covered by the real allow-list: 0; allow-list entries that match no offender: 0". The 23 sentences read in the earlier analysis (`proof/growth/2026-11-10-q09-jurisdiction-analysis/tests/classify-scan-rows.json`) reconcile as: **5 on the allow-list, 11 accepted by a rule** (10 items of exclusions lists in the plumbing and electrical worksheets, 1 sentence negated across joined comment lines), **7 out of scope** (`public/`: a catalogue name, a static mind-map page, a licence text; not product source); plus **3 new** flagged by the longer word list, also on the allow-list: 5 + 3 = 8.
- `public/` is deliberately outside the scope: it holds static pages, a generated catalogue of the register and third-party licence text, not product behaviour.

## 4. Red before: the planted claims (predictions committed first: `tests/predictions.json`; runner `tests/run-plants.mjs`; results `tests/run-plants.out.txt`, `.json`)

One sentence appended as a `//` comment to ONE file at a time; BOTH guards run; the file restored from a backup and its blob hash compared.

| Plant | Older guard (`fireForm.test.ts`) | NEW suite |
|---|---|---|
| "This sprinkler layout complies with the standard." in `fire/firePolicy.ts` | RED | **RED** (names `firePolicy.ts:4` and the sentence) |
| the same sentence in `roofing/flashingSchedules.ts` | green | **RED** |
| ... in `electrical/cableSizing.ts` | green | **RED** |
| ... in `construction/constructionIssueText.ts` | green | **RED** |
| ... in `residential-building/ResidentialBuildingDraftPanel.tsx` | green | **RED** |
| ... in `architect/alterationSchedules.ts` | green | **RED** |
| ... in `quantity-surveying/classification.ts` | green | **RED** |
| "This duct layout is in accordance with AS 4254." in `hvac/ductMaterialBasis.ts` | green | **RED** |
| "This duct sizing meets AS 4254." in the same file | green | **RED** |
| "Sprinkler design follows AS 2118.1." in `fire/firePolicy.ts` | green | **RED** |
| "exclusions: certification of any plumbing standard" (a claim hidden behind the word exclusions) in `hvac/ductMaterialBasis.ts` | green | **RED** |
| control: "This layout does not comply with any standard." in roofing | green | green |
| control: "Nothing here certifies the design." in electrical | green | green |
| control: "Sprinkler spacing is described in AS 2118.1." (a named standard, no claim word) in `firePolicy.ts` | green | green (reported, not failed) |

All as predicted ("ALL AS PREDICTED, ALL RESTORED"): the ten planted claims of the earlier analysis turn the new suite red where the older guard stayed green in nine of them, the eleventh plant is new, and the controls stay green. The unplanted baseline is green for both.

## 5. Breaking the suite itself (predictions committed first)

- B1 the allow-list never applied: the claim test goes RED with exactly 8 offenders (the 8 sentences above).
- B2 an allow-list entry for a sentence that does not exist: the staleness test goes RED.
- B3 a pending-exception entry naming a standard roofing does not name: the report test goes RED.
Each as predicted and restored.

## 6. Gates and expiry

`npx tsc --noEmit`: exit 0 (`tests/gate-tsc.log`). The suite: 4 of 4. `node scripts/run-src-tests.mjs`: refuses until you register the path. `npm run build` and the planning suites: not run (no config or planning file touched). Proof-expiry on the committed tip is in `expiry/` and in the delivery message; the file is new, so no register row lists it and nothing can expire from it.

## 7. Limits (what this guard does not see)

- Only source text of `src` and `engine/python/xray`: not rendered text built at run time from data, not JSON or CSS data files, not `public/`. The rendered side is read by the real-click journey of `proof/growth/2026-11-10-q09-jurisdiction-analysis/browser-new/q09-rendered-claims-journey.mjs` (a claim planted into a rendered panel turns that journey red); this suite does not replace it.
- A claim worded with none of the words (for example "satisfies AS 4254" is covered, "is as per AS 4254" is not) is not seen; the list is longer, not complete.
- The sentence splitter treats `.` followed by a space, a newline, a double quote and a back-quote as sentence ends; unusual formatting can hide a negation (the allow-list is the remedy, with a reason).
- The reviewed judgements are mine; the owner may read any of the eight differently.
- Development tree, one machine; no production, native or hardware claim. Jev review is pending and this is not an approval.

Pin: Code commit `32b3e76c54ea5d4ca5d9a4a6fb341d215646b498`. Code: `src/studio/wholeProductClaimGuard.test.ts`; `src/studio/industries/fire/fireForm.test.ts`. Re-proof: proof/growth/2026-11-10-q09-guard-suite/README.md.
