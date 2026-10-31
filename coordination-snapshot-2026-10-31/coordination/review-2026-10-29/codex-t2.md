# Independent review — merged waves 28–29 October

Review target: branch ref `review/waves-1028-1029` at `c3f7cbc1`; range `e6fe47a5..c3f7cbc1` (63 first-parent merge commits). I reviewed the code-bearing merge diffs and their associated `proof/growth/` README claims, including proof-only merges. I recomputed representative procurement, plumbing, HVAC, fire and structural arithmetic. Five source-confirmed findings follow.

## Findings

### 1. Medium — Procurement line amounts lose cents beyond JavaScript's safe integer range

- Location: `src/studio/pricing/procurement.ts:121` (input bounds at lines 16 and 38).
- Issue: The product and half-up rounding use `BigInt`, but the result in minor currency units is converted to `Number`. Valid inputs can exceed `Number.MAX_SAFE_INTEGER` cents. RFQ offer comparison and purchase-order totals use this result, so totals and potentially the lowest-offer comparison can be wrong by cents.
- Concrete failing input: `rate="999999999.99"`, `quantity="90073"` both pass the schemas. Exact amount is 9,007,299,999,909,927 cents; converting the rounded `BigInt` to `Number` returns 9,007,299,999,909,928 cents, one cent high.
- Severity: Medium.

### 2. Medium — HVAC cooling benchmark can cite the heating source

- Location: `src/studio/industries/hvac/hvacLoads.ts:117`; displayed in `src/studio/industries/hvac/HvacLoadsPanel.tsx:72`.
- Issue: A zone stores one benchmark reference, choosing the heating citation first when present, and the comparison table prints it for both heating and cooling rows. The form accepts separate source references for the heating and cooling benchmark operands, so the cooling row can attribute a figure to the wrong source.
- Concrete failing input: Heating benchmark `2100 W` with source `Winter schedule A`, cooling benchmark `1800 W` with source `Summer schedule B`, and a tolerance. The cooling comparison row displays `Winter schedule A`.
- Severity: Medium.

### 3. Medium — Fire review can be recorded when no figures exist

- Location: `src/studio/industries/fire/fireForm.ts:95-97` and `156-162`; reviewed status is returned at `src/studio/industries/fire/fireDemand.ts:71-84`.
- Issue: A complete basis alone makes `checkedInputs` non-null. `recordFireReview` then accepts a reviewer and date even when the schedule and demand are both absent; `calculateFireForm` returns `totalDemandLs: null` with review status `reviewed`. This contradicts the function's “Enter the figures before recording a review” guard message and permits an empty demand calculation to be marked reviewed.
- Concrete failing input: No zones, heads, hydrants or demand operands; basis has standard, edition and jurisdiction; call `recordFireReview(form, "Reviewer", "2026-10-29")`. It succeeds and the result says `Reviewed` while demand is null.
- Severity: Medium.

### 4. Medium — Structural load report omits the conversion into its reported unit

- Location: `src/studio/industries/structural/structuralReport.ts:19-21`; conversion is in `src/studio/industries/structural/loadCombinations.ts:68-72` and mass cases require `kN` at lines 23-24.
- Issue: The recorded equation says a mass case's value is mass × gravity “in N,” but the implementation converts that product to kN and records the case/result unit as kN. The calculation record therefore omits the ÷1000 conversion needed to explain its reported value.
- Concrete input: A valid mass case with `massKg=1000`, `gravityMPerS2=9.81`, `unit="kN"`, factor `1`: the result is `9.81 kN`; the report equation only describes `9810 N` and does not say how the recorded kN value is obtained.
- Severity: Medium.

### 5. Medium — Referenced-file preflight trusts stored hash metadata instead of hashing bytes

- Location: `src/studio/referencedFiles.ts:55-58` and `65-66`; the success text is at lines 71-74.
- Issue: The preflight compares recorded SHA-256 metadata fields but never computes a digest of the stored plan or photo bytes. For plans it checks byte type and length only; for photos it does not inspect bytes here. It can therefore report the original as present and matching even when same-length bytes have been replaced while the stored SHA metadata remains unchanged. The report's “match their recorded identity” claim is not established by these checks.
- Concrete failing input: A project record and stored-file record both carry the same non-null SHA-256, project/file IDs and name; replace the plan bytes with different bytes of the same length without updating the stored hash field. `checkReferencedFiles` returns `present` and the all-files summary says they match their recorded identity.
- Severity: Medium.

## Review limits

This is a source and proof-package review of the specified merge range. It does not claim production, native, hardware, compliance or professional approval. No code or register was edited. The review branch ref points at `c3f7cbc1`; I inspected that Git tree read-only because preserved untracked captures overlap paths needed for checkout, so the working branch remains `feature/electrical-handover`.


## Waves 8 and 9

Review target: integration commit 0c23bdb0 (full hash 0c23bdb0b7f8962d771695398c132d70ecaa7b76); first-parent range c3f7cbc1..0c23bdb0. FETCH_HEAD advanced to 07a71cc8 on the fresh fetch, so this review stays pinned to the requested 0c23bdb0 tree. This section covers the changes after c3f7cbc1. The Unicode PDF font, C-07/U-10, I-10 and F-03/F-04/F-05/F-08 are in the c3f7cbc1 baseline, which is included as the endpoint of the previous section's e6fe47a5..c3f7cbc1 range; they were already reviewed there and are not repeated here. I reviewed the feature and re-proof README claims and changed register text. Three findings follow.

### 6. Medium — F-06/F-11 can count records as intact when their original bytes are missing or changed

- Location: src/studio/industries/projectRecords.ts:135-151; src/studio/industries/IndustryDraftWorkbench.tsx:30-45, 63-70; src/studio/industries/construction/constructionForm.ts:669-679, 986-1002. Separate photo-byte verification is at src/studio/store.ts:3818-3828.
- Issue: The projectRecords adapter receives only document/photo metadata. It sets supporting-document fileMatches by comparing the register hash field with the project document metadata hash, and copies photos from job.photos. The app separately verifies photo bytes and records ready/missing/corrupt in assetReadiness, but the construction workbench passes only job.photos to the adapter and does not pass that readiness. F-06/F-11 then treat fileMatches as proof that a document is unchanged, and use a listed photo's metadata SHA as closing evidence. This is a parallel implementation of the metadata-versus-bytes flaw in earlier finding 5; fixing that earlier file preflight does not fix this adapter.
- Concrete failing input: A supporting-document register entry and project document metadata both retain SHA-256 H with reviewState confirmed-current, but the referenced file is missing or has different bytes. The adapter still sets fileMatches=true, so a linked hold release or permit is confirmed. For a photo, leave job.photos metadata with SHA-256 H while the photo store reports missing or corrupt; the adapter still lists the photo and the observation closes using H.
- Severity: Medium.

### 7. Medium — X-12 can leave the rejection out of the task journal after a compare-and-swap conflict

- Location: src/studio/assistant/rejectionJournal.ts:35-43; src/studio/assistant/workPacketStore.ts:48-54; error handling and user status at src/studio/assistant/useAssistantChat.ts:299-304.
- Issue: recordRejectionInJournal reads the matching packet and events, then attempts one save. saveWorkEvent rejects if another action/window advanced the packet sequence or audit head. useAssistantChat catches every journal error as null after the design undo and chat rejection mark are saved; it does not retry, and reports that the task is not in this device's records even when it found the matching task and the save failed.
- Concrete failing input: The matching tool-result event is in a task at sequence 12/audit head H. After this tab reads it, another window appends an event, advancing the task to sequence 13/head H2. This tab's save uses the stale packet and fails the compare-and-swap; the design is undone and chat records the rejection, but the task journal has no person-rejected-change event.
- Severity: Medium.

### 8. Low — F-07 can reject a valid photo because its malformed EXIF offset is not converted to unknown

- Location: src/studio/evidence.ts:107-113; the saved photo schema is src/studio/domain.ts:14, 383; validation and rollback are src/studio/evidenceCommands.ts:333 and src/studio/store.ts:3471-3488, 3504-3509.
- Issue: readJpegCaptureTime checks OffsetTimeOriginal only for the shape [+/-]HH:MM, then returns the constructed timestamp. The project photo schema rejects an out-of-range offset such as +24:00. Because addPhotos stores the bytes before applying the schema-validated evidence command, that validation error enters the catch path, deletes the stored bytes and refuses the otherwise valid image. The parser's documented behavior is to return null for malformed offsets and let the photo import.
- Concrete failing input: A valid JPEG with DateTimeOriginal 2026:10:20 09:30:15 and OffsetTimeOriginal +24:00. The reader returns 2026-10-20T09:30:15+24:00; the locked Zod 4.5.4 ISO date-time validator rejects that offset, so addPhotos rolls back and rejects the image instead of storing it with capturedAt=null.
- Severity: Low.

## Review limits

This is a source, proof-README and register-text review of the specified range. The wave-9 re-proof packages use d0a5cdab, which is after all six feature merges in the first-parent sequence; the src tree at d0a5cdab matches FETCH_HEAD, so their code tip includes this wave's code. F-02's re-pin at 9131a19c remains current because the following F-07 merge changes none of its listed source files. The register keeps N-14 partial with its installed-equipment revision link open, T-14/T-15 partial, X-07/X-12 proposed verified pending the next pinned re-proof, and B-05/B-11 partial with their limits stated. I hand-checked the U-11 figures: 13' 1 1/2" = 157.5 in = 13.125 ft = 4.0005 m; 1/4" = 1'-0" gives 12/0.25 = 48; 1" = 20'-0" gives 240; the fixture has no UserUnit, so default PDF user space is 1/72 inch per unit ([Adobe PDF Reference, section 4.2](https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/pdfreference1.4.pdf)): 360 units × 48 / 72 = 240 in = 20 ft; 4.0005 m / 400 units = 0.01000125 m/unit, so 200 units is 2.00025 m = 78.75 in = 6' 6 3/4". I did not rerun browser journeys or gates, inspect captures independently, check out a branch, or edit code or the register. The earlier five findings remain unchanged.



## Wave 10

Review target: integration commit 07a71cc8db27767c271dc31b47a77cfc414f8853; first-parent range 0c23bdb0..07a71cc8.

The first-parent log for this range, newest to oldest, is: 07a71cc8 docs/countdown; 96ddac1b E-13/X-13 proof pin; 36256b49 E-13/X-13 proof steps; 44e434d1 register and wording update; d94e107f procurement exact-cents merge; c2d3c2c5 E-13/X-13 re-proof; ea5de14b F-14 merge; 20944b3d test-manifest update; d7b6c039 X-11/X-14 merge; a03e19bd F-01 merge; 78a83f98 model-parts-width merge; df3b2fbb PDF-font-writers merge; e5f18a90 lifecycle merge.

The lifecycle merge adds proof README files for B-05, B-09, B-11, Q-12, B-10 re-proof, V-01 and Z-09. The PDF merge adds pdf-font-writers/README.md; model-parts-width adds model-parts-width/README.md; F-01 adds F-01 and F-02 README files; the assistant merge adds X-11 and X-14 README files; F-14 adds F-14 plus F-01/F-02 re-proof README updates; procurement adds exact-cents, P-11 and P-12 README updates. I reviewed the source diffs and these proof README claims at the pinned target. The B-09 README itself already records the restore-preview wording issue below. Three findings follow.

### 9. Low — B-09 restore preview says an absent current-project record will be preserved

- Location: src/studio/backupRestorePreflight.ts:78-80,194-199; the preview renders rows at src/studio/BackupRestoreReview.tsx:60-62.
- Issue: Current-project module rows are assigned policy preserve even when their saved value is absent, so the message is still “Existing value remains untouched.” The target-project row for the same record can say “add.” The preview renders the label, action and message but omits the row's project scope, leaving duplicate labels ambiguous. The B-09 README acknowledges this wording as misleading; it remains in the merged code.
- Concrete input: The recipient has current project A with no saved Architectural design record and reviews a snapshot for project B that contains one. The preview says A's absent record will be preserved, while the same unlabeled record type for B will be added.
- Severity: Low.

### 10. Medium — X-11's reported-token cap can be exceeded by an input estimate error

- Location: src/studio/assistant/workPacketRuntime.ts:118-120,131-147; src/studio/assistant/usageCost.ts:134-144.
- Issue: The request output limit subtracts the app's ceil(characters/4) input estimate, not provider-counted input. A provider enforces the output limit but cannot correct an input underestimate. The proof uses a stand-in and no live model; the README discloses that tokenizers can differ, but the proposed verified claim says provider usage “is capped.”
- Concrete failing input: Reuse the proof's first request estimated at 26,544 input tokens with a 30,000 cap. The app permits 3,456 output tokens. If the provider counts 26,545 input tokens for that same request and it emits all 3,456 permitted output tokens, reported usage is 30,001, over the configured cap.
- Severity: Medium.

### 11. Medium — F-14 trusts a return file's base hash and can overwrite an office edit

- Location: src/studio/industries/construction/fieldCopies.ts:29-30,96-110,153-159.
- Issue: The parser checks that each base hash has 64 lowercase hexadecimal characters but does not bind the return's copyId or base hashes to the local form.fieldCopyOf recorded when the field copy was opened. bringBackFieldCopy classifies the current section using the incoming file's base; a forged base that matches the office's current section makes the field's value win without preserving the office version as a conflict.
- Concrete failing input: The original punch-list base hash is H0. After opening the copy, the office changes Task 1 assignee to Lee (office) with hash H1; the field return changes it to Sam (site). Change only the return's base punch-list sha256 from H0 to H1. The 64-hex value passes parsing, bases.has(mine) is true, and the return replaces Lee (office) with Sam (site) without a kept copy.
- Severity: Medium.

### Review limits

This is a read-only review of the source diffs and proof README claims in the pinned range. I did not run tests, build, browser journeys or gates, and did not independently inspect captures. No checkout, code edit or register edit was made.


## Waves 11–13a

Review target: integration commit 3d714f1b46ca4f8ff9ba8fabca3076829f4a0947; first-parent range 07a71cc8db27767c271dc31b47a77cfc414f8853..3d714f1b.

The code-bearing merges and their proof README or delivery packages reviewed at the target were: U-05 keyboard placement (proof/growth/2026-10-29-u05-design-keyboard/README.md); H-04, H-09 and S-14 review fixes (three review-fix READMEs); C-08 transforms; E-06 removal history; B-02 save status; assistant X-row proof pins; electrical N-03/N-04/N-09 delivery and proof packages; quote PDF total rule; E-15 percentage items and quote-review total; I-10 referenced-file bytes; R-11 design-option review; draft quote total; field review fixes for F-14/F-06/F-11/F-07; E-14 forecast; R-01 to R-14 3D review packages; and C-12 attached dimensions / new element names. The feature diffs and their associated proof documentation were checked read-only. Three findings follow.

### 12. Low — E-15 splits one currency/tax group when source precision differs

- Location: src/studio/pricing/estimateComposition.ts:63,85,128; accepted amount precision is src/studio/pricing/priceBooks.ts:17.
- Issue: Measured lines are grouped with their source decimals, while each preliminary enters at two decimals; the later group key still includes decimals. A measured line and preliminary with the same currency and tax treatment can therefore become two groups and have their tax rounded separately, contrary to the single-tax-per-group composition.
- Concrete failing input: An AUD price-book line at rate 0.005, quantity 1, with amountDecimals: 3, and a fixed preliminary of AUD 0.01, both tax excluded at 10%. The measured group computes tax as AUD 0.001; the preliminary group computes AUD 0.00. Combined at the accepted 3-decimal precision, AUD 0.015 × 10% rounds half up to AUD 0.002. The split therefore undercounts the same group's tax by AUD 0.001 and shows two AUD groups with the same tax treatment.
- Severity: Low.

### 13. Low — F-07 accepts EXIF offsets outside its documented range

- Location: src/studio/evidence.ts:113-115,201; the stated range is also in proof/growth/2026-10-29-field-review-fixes/README.md:95.
- Issue: The new validation checks the hour against 12/14 and separately allows any minute from 00 through 59. It therefore accepts offsets beyond the documented real range -12:00 to +14:00. Zod's ISO offset syntax accepts such values, so the import stores an impossible capture timestamp instead of treating that EXIF time as unknown.
- Concrete failing input: A valid JPEG with DateTimeOriginal=2026:10:20 09:30:15 and OffsetTimeOriginal=+14:30 yields and stores 2026-10-20T09:30:15+14:30. The parser should return null for an offset beyond +14:00.
- Severity: Low.

### 14. Low — E-14 converts valid aggregate cents to unsafe JavaScript numbers

- Location: src/studio/pricing/costControl.ts:110-111,129-130; accepted event limits are src/studio/pricing/priceBooks.ts:120,176.
- Issue: The forecast accumulates cost-to-date and final cost as bigint, then converts their minor-unit totals to Number. Above Number.MAX_SAFE_INTEGER cents those fields can round by a cent. verifyReconciliation then compares the exact decimal strings with BigInt values reconstructed from the rounded number fields and rejects the otherwise schema-valid reconciliation.
- Concrete failing input: Record 91 accepted cost events of AUD 999999999999.99 before recording a forecast with estimate-to-complete 0. Each event is within the 12-digit amount schema and 91 is within the 5,000-event limit. The exact cost-to-date / forecast final is AUD 90999999999999.09, or 9099999999999909 cents, which is above Number.MAX_SAFE_INTEGER; converting it to Number loses cents, so the forecast's exact text no longer equals the reconstructed minor-unit field and verification fails.
- Severity: Low.

## Review limits

This is a read-only source, proof-README and delivery-note review of the pinned range. I did not run tests, build, browser journeys or gates, or independently inspect captures. No checkout, code edit or register edit was made. The chief's wave 13a outbox entry separately notes the long preliminary-label PDF overprint; I have not duplicated that already-open issue.
## Waves 19-29

Review target: integration commit 7683fbe5d2223dae570a744277ac999d5ba56e5d; first-parent range 418c96e9..7683fbe5. I reviewed the source changes, their feature and re-proof READMEs, and the changed register wording. Four new findings follow.

### 15. Medium - Truncated DXF layer names can merge distinct layers and their visibility

- Location: src/studio/architect/dxfLayers.ts:97-99, 113-139.
- Issue: Imported names are truncated to 60 characters and then used as case-insensitive map keys. Two distinct source names with the same first 60 characters collapse into one X-Ray layer. Their objects are both mapped to that layer, and the last table entry's frozen/locked state is applied to both. The C-06 README says imported objects return to layers of their names and describes only shortening warnings; this collision changes membership and can hide or unlock the wrong objects.
- Concrete failing input: A DXF has layers A = 60 X characters followed by A and B = the same 60 X characters followed by B. A is visible and unlocked; B is frozen. Put one LINE on each. Import produces one layer and maps both lines to it, so the visible line can be hidden with the B flags.
- Severity: Medium.

### 16. Medium - Spline flattening can exceed its declared tolerance between sample points

- Location: src/studio/architect/draftingCurves.ts:63-78.
- Issue: Each candidate chord is accepted after checking only the curve at one-quarter, one-half and three-quarters of the interval. A cubic can exceed the tolerance between those samples. This contradicts the C-01/C-02 README and source comments that the flattened curve stays within the declared tolerance.
- Concrete failing input: A clamped cubic with control points (0,0), (333333.333,-352), (666666.667,352), (1000000,0) and tolerance 100 mm. Its y coordinate is 2112*t*(1-t)*(t-0.5). The checked points at t=0.25 and 0.75 are 99 mm from the chord, and t=0.5 is on it; the [0,0.5] child checks at t=0.125, 0.25 and 0.375 are also below 100 mm. The curve's maximum deviation at t=(3-sqrt(3))/6, about 0.2113, is about 101.6 mm, so the chord is accepted over tolerance.
- Severity: Medium.

### 17. Medium - Q-07 can say an issued design matches when an older snapshot has no layer table

- Location: src/studio/consistency.ts:116-123; the missing-table refusal used by issue reconstruction is at src/studio/architect/revisionDelta.ts:191-195.
- Issue: checkIssuedDrawings calls layersOf on the raw snapshot. When an issue made during wave 28 has object layer IDs but no saved drawingLayers table, layersOf treats it as the default General layer. The comparison only counts current layers whose IDs exist in that fabricated prior map, so it skips the custom layer's visibility. Unlike extractProjectModel, the Q-07 comparison does not refuse the incomplete snapshot and can report agreement. The issue-snapshots README's test covers new complete snapshots, not this Q-07 legacy case.
- Concrete failing input: Issue revision 2 has a wall with layerId Existing, but its snapshot has no drawingLayers table; at issue time Existing was hidden. Revision 3 has the same wall and a layer table where General is visible and Existing is now visible. With no other changes, checkIssuedDrawings returns agree even though the issued sheet omitted the wall and the current design shows it.
- Severity: Medium.

### 18. Low - The CAD import preview omits new curve objects from its counts

- Location: src/studio/architect/importPreview.ts:45-49, 52-66.
- Issue: For a parametric X-Ray DXF, the preview draws the candidate through primitives but its holds list counts neither polylines nor splines. Its description of the current design also omits both, so a design containing only curves is described as "nothing drawn." The JSON restore summary added in this range counts curves, but it is a separate preview path; this CAD import summary does not.
- Concrete failing input: An unchanged X-Ray DXF contains one polyline and one spline and no walls, openings, slabs, roofs, lines, circles or arcs. The preview drawing contains both curves, while its holds list reports no curves; if the current design has the same contents, the replacement sentence says "nothing drawn."
- Severity: Low.

### Review limits

Read-only source, proof-README and register-text review of the specified range. No tests, build, browser, expiry gate or independent CAD reader was run, as CODEX-A directs. No checkout, code or register edits were made. I-09 typed-export sample arithmetic and the stated R-07/R-08, C-05 and C-06 proof boundaries did not reveal another mismatch in the material reviewed. The D-13/D-15 README and register already disclose the narrow wave-28 legacy issue whose snapshot omitted curves on the default layer; I did not duplicate that already-named limitation as a new finding.


## Waves 30-35

Review target: integration commit `bc2477a369ab5ddeb8c7ce98b74139e6b560ebb3`; range `7683fbe5..bc2477a36` (waves 30-35). Reviewed source, then the associated proof READMEs, then changed register text. Four findings follow.

### 19. Medium - U-14 redaction skips private strings shorter than three characters

- Location: `src/studio/supportReport.ts:70-76`; project-name schema at `src/studio/domain.ts:566-570`; register acceptance at `PROFESSIONAL-A-Z-CHECKLIST.md:466`.
- Issue: `privatePatterns` drops every trimmed private string shorter than `MIN_WHOLE = 3`. The project schema accepts a one-character name, while U-14 says project names and private text are removed from every report string. A short private name quoted in the person's report text or an error/log string therefore has no pattern and is retained.
- Concrete failing input: Name a project `AB`, then submit the report text `The AB project failed`. The collected project name is skipped by `add`, so the report's cleaned text still contains `AB`.
- Severity: Medium.

### 20. Medium - Federation can collapse distinct vertices at supported shared origins

- Location: `src/studio/modelFederation.ts:20-22,75-89`; consuming mesh and bounds at `src/studio/federatedScene.ts:9-28`.
- Issue: Origins and coordinates are accepted up to 1e9, but `placeFederatedPositions` adds the shared origin before storing the result in `Float32Array`. At a 500,000 m coordinate the Float32 spacing is 0.03125 m, so ordinary 0.01 m vertex separations can round to the same coordinate. The federated mesh and bounds then lose geometry that the double-precision point transform preserves.
- Concrete failing input: A model has vertices `[0,0,0]` and `[0.01,0,0]` metres and shared origin `[500000,0,-500000]`. Both x values round to 500000 and both z values to -500000 in the output buffer, collapsing the 10 mm edge.
- Severity: Medium.

### 21. Medium - R-09 displays a distance less accurately than its stated bound

- Location: `src/studio/DesignMeasureControls.tsx:3-4,23-26`; bound calculation at `src/studio/designMeasurement.ts:32-35`; proof at `proof/growth/2026-10-30-review3d-R-09-design/README.md:69,121-123`.
- Issue: Components and distance are formatted to 0.001 m (1 mm), but the visible accuracy statement says `within 0.17 mm`; the display's rounding error is not included. The accuracy text also formats sub-1 mm bounds with `toFixed(2)`, which can round an upper bound down.
- Concrete failing input: The documented diagonal shows dX 9.160 m and dZ -6.160 m, then displays 11.039 m. The exact norm of those displayed components is 11.0386231025 m, so the shown distance differs by 0.3769 mm, more than the stated 0.17 mm bound.
- Severity: Medium.

### 22. Low - U-14 register still lists the source-banner redaction issue as open

- Location: `PROFESSIONAL-A-Z-CHECKLIST.md:466`; `src/studio/Studio.tsx:493-494,572,669`.
- Issue: The register says the Drawings "Plan source needs attention" banner prints a refused filename raw and remains assigned for a `safeErrorText` fix. In this target tree both drawing-pane banners use `IntegrityNotice`, whose message is passed through `safeErrorText`. That is a stale open note; the code path now applies credential-shape redaction. This is a source inspection, not a fresh browser confirmation.
- Concrete example: A refused filename containing `api_key=PlantedFileKey0123456789abcdef` is supplied to the source-error banner; the rendered `IntegrityNotice` calls `safeErrorText` before placing the message in the page.
- Severity: Low.

### Targeted wave 36 follow-up

Targeted only the changes relevant to findings 15-18 between `bc2477a36` and `65885b908a4b157dec3a5f234af6bbb0b9465b92`. Findings 15 and 16 remain open: the layer-name sanitizer and spline flattener were unchanged. Finding 17 remains open: wave 36 adds block collections to the issued-drawing comparison but still has no refusal for a legacy snapshot missing its `drawingLayers` table. Finding 18 remains open: the CAD preview now counts block instances, but its parametric candidate summary still omits polylines and splines. No additional finding was added from this targeted diff.

### Review limits

Read-only source, proof-README and register-text review by commit hash. I did not run tests, builds, browsers or gates, and did not independently reopen the captured images. The wave 36 check was limited to the changes relevant to findings 15-18, not a review of that full range. No checkout, product-code edit or register edit was made.
