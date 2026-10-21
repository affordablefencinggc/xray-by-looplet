// One record per register row landed from the pricing, takeoff-saving and project-lifecycle lane (Chat 2).
// Every figure below was produced by the executed tests and browser harnesses named in each package.
// The generator tools in ./tools read this file; nothing here is a claim beyond those packages.
const PKG = (name) => "proof/growth/2026-10-22-" + name;

export const ROW_ORDER = ["E-05", "E-06", "E-04", "E-08", "E-09", "E-10", "E-12", "E-13", "E-07", "B-03", "B-08", "B-14", "B-02", "E-14", "E-15", "E-11"];

export const rows = {
  "E-05": {
    title: "Unit and pack normalization", state: "verified", pkg: PKG("e05-unit-pack-normalization"), harness: "e05-unit-pack-normalization",
    acceptance: "Each/metre/square-metre/pack conversion shows its dimensional basis.",
    priorState: "gap",
    summary: "The conversion engine landed earlier (checkpoint dimensional-pack-normalization, b76b3916) but the row was never proven in the running app. A synthetic material register is committed through the store and mapped to a synthetic supplier book in the real Estimate tab. Linear metres against a per-metre rate show their basis (1 lm = 1 m; 1 m = 1 m; 16 lm x 1 m/lm / 1 m/m = 16 m); an each quantity against a per-metre rate fails closed (Cannot convert each materials to length supplier rates, Save disabled); a pack rate demands explicit pack contents and whole-pack rounding up (13 ea at 5 each per pack = 2.6 pack -> 3 pack). The priced worksheet shows 16 m x 8.40 = AUD 134.40 and 3 pack x 120.00 = AUD 360.00 (subtotal AUD 494.40), the same mapping and basis survive a reload, and the exported CSV carries the same basis text.",
    changed: [
      "`src/studio/pricing/priceBooks.css`: the material-pricing table's action column is now a fixed 5.5rem and the round-up label may wrap, so every Save button is fully inside the table at 1280x800 (a clipped Save column was found by the first capture).",
      "No change to `src/studio/pricing/unitNormalization.ts` in this slice; it is the earlier checkpoint's code, now exercised in the browser.",
    ],
    code: ["src/studio/pricing/unitNormalization.ts", "src/studio/pricing/unitNormalization.test.ts", "src/studio/pricing/PriceBookPanel.tsx", "src/studio/pricing/priceBooks.css"],
    suites: [{ name: "unit normalization and BOM pricing", log: "tests/unit-normalization-and-bom.log", note: "unitNormalization.test.ts and bomPricing.test.ts" }],
    red: ["With the old 8 percent action column the harness assertion failed (scrollWidth 536 against clientWidth 520); with the fix it passes (520/520 desktop, 734/734 tablet)."],
    browser: [
      "Material register seeded through the store (plain-browser Generate BOM needs the native engine), supplier CSV imported through the real file chooser.",
      "Cross-dimension pairing refused with Save disabled; per-metre basis shown; pack contents and round-up required; 13 sheets at 5 per pack become 3 packs.",
      "Worksheet AUD 134.40 + AUD 360.00 = AUD 494.40; mapping, basis and quantities identical after reload; priced-worksheet CSV downloaded and checked for the same basis text.",
      "Harness asserts every Save button is inside the table with no sideways scroll at both viewports.",
    ],
    limits: [
      "Supported units are each, metre/centimetre/millimetre, square metre/centimetre/millimetre and named package units with explicitly entered contents. Volume, mass, feet and arbitrary text such as 'box of 12' are not supported and fail closed.",
      "Historical factor-only mappings keep their old calculation and are marked for review.",
      "The material register was seeded through the store; a committed register from the native quantity engine was not exercised.",
      "The rate select truncates its label (for example SUP-RAI) at this width; the full text is in the dropdown. Cosmetic.",
    ],
  },

  "E-06": {
    title: "Apply and remove a price book", state: "partial", pkg: PKG("e06-apply-price-book"), harness: "e06-apply-price-book",
    acceptance: "Impact preview preserves manual overrides and supports undo.",
    priorState: "gap",
    summary: "Moving priced worksheet lines to another revision of the same price book now has an impact preview (per line: will change, already on the revision, kept because the unit, currency, tax basis or stock code does not match, or kept because the estimator chose to keep its rate), an apply that re-pins only the changing lines, and an undo that restores the previous pins exactly. The undo record is saved with the library and survives a reload. In the browser, three lines on revision 1 were previewed against revision 2: one changes (18.50 to 24.00, +5.5), one is kept because its unit differs (ea to m) and one is kept by choice; applying moves one line, a reload keeps it and the undo record, and Undo puts all three lines back on revision 1.",
    changed: [
      "`src/studio/pricing/priceBookApply.ts` (new): plan, apply and undo. Unit, currency and tax-basis mismatches are skipped, never converted. Lines priced from the material register are skipped with a reason, because their mapping pins a revision of its own and a later material sync would revert the apply.",
      "`src/studio/pricing/ApplyRevisionSection.tsx` (new) and a mount in `src/studio/pricing/PriceBookPanel.tsx`: the preview, the keep-this-rate choice, Apply and Undo last apply.",
      "`src/studio/pricing/priceBooks.ts`: optional `lastApply` on the library so the undo record persists.",
      "`src/studio/pricing/priceBooks.css`: the keep-rate checkbox row.",
      "The skip of material-register lines was added AFTER the first harness run. The apply suite and this harness were re-run on the H0 tree, and the captures and JSON in this package come from that re-run.",
    ],
    code: ["src/studio/pricing/priceBookApply.ts", "src/studio/pricing/priceBookApply.test.ts", "src/studio/pricing/ApplyRevisionSection.tsx", "src/studio/pricing/priceBooks.ts", "src/studio/pricing/PriceBookPanel.tsx", "src/studio/pricing/priceBooks.css"],
    suites: [{ name: "priceBookApply", log: "tests/priceBookApply.log", note: "priceBookApply.test.ts" }],
    red: ["Disabling the undo drift check failed the undo test.", "Applying to a material-register line (the skip removed) failed the new BOM-line test."],
    browser: [
      "Three priced lines on revision 1 of one book, revision 2 appended; preview shows 1 will change (18.50 -> 24.00, +5.5), 1 cannot be applied (unit ea to m), and the third kept by choice.",
      "Preview does not change saved data; Apply moves one line to revision 2 and stores lastApply; reload keeps both; Undo restores the three revision-1 pins exactly and clears the undo record.",
    ],
    limits: [
      "Partial: the acceptance text speaks of measured quantities. Lines priced from the material register are skipped by design (change their mapping instead), and there is no path that removes a whole price book from measured quantities.",
      "There is no manual-rate concept on a worksheet line; 'manual override' here means a line the estimator chooses to keep at its current rate.",
      "Only the last apply can be undone, and undo is refused if a line moved or was removed after the apply.",
      "Development browser only; no production or native claim.",
    ],
  },

  "E-04": {
    title: "Currency, tax and effective dates", state: "verified", pkg: PKG("e04-reviewed-conversion"), harness: "e04-reviewed-conversion",
    acceptance: "Mixed currencies never total without a reviewed conversion.",
    priorState: "partial",
    summary: "The register's remaining boundary was that no reviewed conversion path existed, so mixed currencies were only separated. A reviewed conversion (from, to, rate, source, effective date, reviewer, decimals) can now be added, listed and removed. Without one, AUD and USD totals stay separate with the reason shown; with a reviewed USD to AUD rate of 1.5 the worksheet total becomes AUD 68.50 (AUD 37.00 + USD 21.00 x 1.5 = AUD 31.50), kept after a reload; removing the conversion separates the currencies again, and priced lines are never rewritten.",
    changed: [
      "`src/studio/pricing/currencyConversion.ts` (new): add and remove a reviewed conversion, pick the latest effective rate for a pair, exact integer conversion rounded half up to the target decimals, and totals that convert per currency and tax group and never merge tax bases.",
      "`src/studio/pricing/ConversionSection.tsx` (new) and a mount in `src/studio/pricing/PriceBookPanel.tsx`.",
      "`src/studio/pricing/priceBooks.ts`: optional `conversions` on the library.",
    ],
    code: ["src/studio/pricing/currencyConversion.ts", "src/studio/pricing/currencyConversion.test.ts", "src/studio/pricing/ConversionSection.tsx", "src/studio/pricing/priceBooks.ts", "src/studio/pricing/PriceBookPanel.tsx"],
    suites: [{ name: "currencyConversion", log: "tests/currencyConversion.log", note: "currencyConversion.test.ts" }],
    red: ["Letting different tax bases merge failed three tests (the per-group total, the half-up rounding case and the latest-effective-date case)."],
    browser: [
      "Two synthetic books (AUD 100.00 rate, USD 7.00 rate), one priced line each; totals show AUD 37.00 and USD 21.00 separately with 'No reviewed conversion from USD to AUD; shown separately.'",
      "After a reviewed 1.5 conversion with source, date and reviewer the total reads AUD 68.50; the saved library keeps one conversion after a reload; Remove USD to AUD separates the currencies again and the priced lines are unchanged.",
    ],
    limits: [
      "The conversion's effective date is recorded and shown, and the latest effective date for a pair wins; it is not matched against a price or estimate date.",
      "Conversions must be to the target currency's decimals as entered; no automatic rate lookup.",
      "Composition with escalation, adjustments and tax, and the sealed quote total, are covered by E-13.",
    ],
  },

  "E-08": {
    title: "Material, labour and plant build-ups", state: "partial", pkg: PKG("e08-e09-build-up"), harness: "e08-e09-build-up",
    acceptance: "Assembly rate reconciles to separately editable components.",
    priorState: "partial",
    summary: "Plant is now a separately pinned component of a contractor rate revision, beside material and labour: an hourly plant supplier rate, plant hours per measured unit and a stated basis. For a 5 m wall with an independently worked build-up the UI shows material 57.75, labour 100.00, plant 125.00, markup 56.55, net 339.30, GST 33.94 and a total of 373.24; the totals reconcile in integer cents (material + labour + plant + markup = net, net + tax = total), the immutable revision stores the plant total, and it is read back after a reload. Existing snapshots without plant keep their exact bytes (a frozen golden proves it).",
    changed: [
      "`src/studio/industries/quantity-surveying/qsRateBook.ts`: optional `plant`, `yieldFactor` and `labourHoursPerUnit` on a rate revision; optional `plantSource` on a priced item; `plantMinor` in totals only when plant is priced; reconciliation includes plant.",
      "`src/studio/industries/quantity-surveying/qsDeltaComparison.ts`: the revision comparison passes the plant source so plant is never dropped from the counterfactual.",
      "`src/studio/industries/quantity-surveying/qsPackageExport.ts`: CSV build-up columns and PDF audit lines appear only when plant, yield or hours are used.",
      "`src/studio/industries/quantity-surveying/QSWorksheet.tsx`: plant treatment, plant pin, hours and basis fields, a Plant total and a plant source line.",
      "`src/studio/industries/quantity-surveying/qsFrozenSnapshot.test.ts` and `fixtures/qs-frozen-snapshot.v1.json`: a golden snapshot produced by the engine BEFORE this change; `qsBuildUp.test.ts`, `qsBuildUpExport.test.ts`.",
    ],
    code: ["src/studio/industries/quantity-surveying/qsRateBook.ts", "src/studio/industries/quantity-surveying/qsDeltaComparison.ts", "src/studio/industries/quantity-surveying/qsPackageExport.ts", "src/studio/industries/quantity-surveying/QSWorksheet.tsx", "src/studio/industries/quantity-surveying/qsBuildUp.test.ts", "src/studio/industries/quantity-surveying/qsBuildUpExport.test.ts", "src/studio/industries/quantity-surveying/qsFrozenSnapshot.test.ts"],
    suites: [{ name: "QS build-up, export and frozen snapshot", log: "tests/qs-new-suites.log", note: "qsFrozenSnapshot.test.ts, qsBuildUp.test.ts and qsBuildUpExport.test.ts" }],
    red: ["Always emitting plantMinor failed the frozen golden byte test.", "Dropping the plant source from the revision comparison failed the delta test.", "Disabling the CSV build-up columns failed the export test."],
    browser: [
      "SC-10 seed adapted to current code (active plan project id, run source reference, calibration source hash): a synthetic 5 m wall bound through the product UI, a rate saved with yield 1.05, wastage 10 percent, labour 0.5 h/m at 40 per hour, plant 0.25 h/m at 100 per hour, markup 20 percent, GST 10 percent.",
      "Displayed: material 57.75, labour 100.00, plant 125.00, markup 56.55, net 339.30, tax 33.94, total 373.24, matching a hand-worked example (GST rounds half up per component: 577.50 to 578 and 115.50 to 116, so 33.94, not 10 percent of net).",
      "An immutable cost revision is recorded with plant 125.00; the stored record reads back the same after a reload.",
    ],
    limits: [
      "Partial, as the register already stated: broader assemblies (the acceptance asks for an assembly rate) and production-built or native qualification remain; no tick.",
      "The seeded job lives in memory, so the reload check reads the durable draft record rather than re-opening the worksheet.",
      "Plant is a single hourly-rate component per rate revision, not a plant schedule.",
    ],
  },

  "E-09": {
    title: "Waste, yield and productivity", state: "verified", pkg: PKG("e08-e09-build-up"), harness: "e08-e09-build-up",
    acceptance: "Assumptions remain separate from measured net quantities.",
    priorState: "partial",
    summary: "The register's remaining boundary was that yield and productivity assumptions did not exist. A rate revision can now carry a yield factor (supplier material units consumed per measured unit, labelled so it cannot be read as coverage) and labour hours per measured unit (the labour rate must then be hourly), both exact decimals beside the existing wastage percentage. The measured quantity (5 m) is never overwritten: the priced item keeps quantity 5 and shows the material quantity including yield and wastage separately (5 x 1.05 x 1.10 = 5.775 m).",
    changed: [
      "`src/studio/industries/quantity-surveying/qsRateBook.ts`: optional `yieldFactor` and `labourHoursPerUnit`, exact multiplication, labour hours require a labour pin on an hourly supplier rate.",
      "`src/studio/industries/quantity-surveying/QSWorksheet.tsx`: 'Supplier units used per measured unit' and 'Labour hours per measured unit' fields and the note that yield is consumption, not coverage.",
      "Shared with E-08 in the same package: golden snapshot, build-up and export tests.",
    ],
    code: ["src/studio/industries/quantity-surveying/qsRateBook.ts", "src/studio/industries/quantity-surveying/QSWorksheet.tsx", "src/studio/industries/quantity-surveying/qsBuildUp.test.ts", "src/studio/industries/quantity-surveying/qsFrozenSnapshot.test.ts"],
    suites: [{ name: "QS build-up, export and frozen snapshot", log: "tests/qs-new-suites.log", note: "frozen snapshot 3, build-up 6, export 1" }],
    red: ["A yield of 2 changes only the material quantity (6.6 m) and leaves labour per measured unit unchanged; the test fails if yield leaks into labour.", "Hours without a labour pin, or on a per-metre labour rate, are refused by the schema and the unit check."],
    browser: ["Same harness as E-08: yield 1.05 and 0.5 labour hours per metre on a 5 m wall; the worksheet shows 'Material incl. wastage: 5.775 m' while the measured quantity stays 5 m; the recorded revision stores the three assumptions and reloads unchanged."],
    limits: [
      "Yield is a consumption factor (supplier units per measured unit). Coverage-style yield (area per sheet) is not modelled because it divides to non-terminating decimals, which the exact-decimal engine avoids.",
      "The QS engine has no ordered-quantity rounding, so no round-up applies to the yield-derived quantity; money rounds half up per component as the engine already states.",
      "Productivity is labour hours per measured unit only; no crew, output-rate or learning-curve model.",
      "Development browser only; the seeded job is in memory.",
    ],
  },

  "E-10": {
    title: "Discount, margin and contingency", state: "verified", pkg: PKG("e10-adjustments"), harness: "e10-adjustments",
    acceptance: "Formula order is explicit and totals independently reconcile.",
    priorState: "gap",
    summary: "Discount, contingency and margin are now applied to the priced worksheet in one fixed, shown order per currency and tax group: discount on the subtotal, contingency on the discounted amount, then margin (a markup on cost, as Daniel decided) on the amount after contingency. The estimator types all three percentages; none is defaulted. Money errs upward: the discount rounds down to the cent, contingency and margin round up. An independent exact re-derivation is shown as DOES NOT RECONCILE if it ever disagrees. In the browser a 1000.00 subtotal with 7.5 / 5 / 12 percent becomes 925.00, +46.25, +116.55 = 1087.80 with the full formula on screen, and an out-of-range discount (101) is refused with nothing saved.",
    changed: [
      "`src/studio/pricing/estimateAdjustments.ts` (new): fixed order, rounding, per-group adjustment and `verifyAdjustedTotal`.",
      "`src/studio/pricing/AdjustmentsSection.tsx` (new) and a mount in `src/studio/pricing/PriceBookPanel.tsx`.",
      "`src/studio/pricing/priceBooks.ts`: optional `adjustments` on the library.",
    ],
    code: ["src/studio/pricing/estimateAdjustments.ts", "src/studio/pricing/estimateAdjustments.test.ts", "src/studio/pricing/AdjustmentsSection.tsx", "src/studio/pricing/priceBooks.ts", "src/studio/pricing/PriceBookPanel.tsx"],
    suites: [{ name: "estimateAdjustments", log: "tests/adjustments-suite.log", note: "estimateAdjustments.test.ts" }],
    red: ["Rounding contingency down failed the rounding test.", "Applying contingency to the original subtotal instead of the running amount failed four tests."],
    browser: ["Subtotal AUD 1000.00; 101 percent discount refused, nothing stored; 7.5 / 5 / 12 saved gives 1087.80 with '1000.00 - discount 7.5% (75.00) + contingency 5% of 925.00 (46.25) + margin 12% of 971.25 (116.55) = 1087.80'; the saved percentages and total are present after a reload."],
    limits: [
      "Margin is a markup on cost (cost x 1.12 for 12 percent), not margin on selling price; this is stated in the UI.",
      "Tax is not recalculated here. The composition with escalation, conversion and tax, and the sealed quote total, are E-13.",
      "One adjustment set per project; no per-line or per-scenario sets; no stored history of earlier percentages.",
      "The refusal message does not name which field is out of range.",
    ],
  },

  "E-12": {
    title: "Escalation and exchange rates", state: "verified", pkg: PKG("e12-escalation"), harness: "e12-escalation",
    acceptance: "Source and effective date bind each applied factor.",
    priorState: "gap",
    summary: "A reviewed escalation factor (name, percentage, all books or one book, rates dated on or before a cut-off, effective date, source, reviewer) raises priced lines in effective-date order, compounding, with each step rounded up to the cent; lines whose supplier rate is dated after the cut-off are skipped with the reason shown, and a factor never lowers a rate. Priced lines and supplier rates are never rewritten. Exchange rates are the reviewed conversions of E-04, which carry the same source, effective date and reviewer. In the browser 1000.00 + 4 percent = 1040.00, then +3 percent = 1071.20, each step showing its source, effective date and reviewer; a negative percentage is refused, removing a factor restores the earlier figure, and the state survives a reload.",
    changed: [
      "`src/studio/pricing/estimateEscalation.ts` (new): add and remove a reviewed escalation, compounding, skip reasons and `verifyEscalatedLine`.",
      "`src/studio/pricing/EscalationSection.tsx` (new) and a mount in `src/studio/pricing/PriceBookPanel.tsx`.",
      "`src/studio/pricing/priceBooks.ts`: optional `escalations` on the library.",
    ],
    code: ["src/studio/pricing/estimateEscalation.ts", "src/studio/pricing/estimateEscalation.test.ts", "src/studio/pricing/EscalationSection.tsx", "src/studio/pricing/priceBooks.ts", "src/studio/pricing/PriceBookPanel.tsx"],
    suites: [{ name: "estimateEscalation", log: "tests/escalation-suite.log", note: "estimateEscalation.test.ts" }],
    red: ["Rounding steps down failed the compounding test.", "Dropping the rate-date cut-off failed the book and cut-off test."],
    browser: ["Line 1000.00; -1 percent refused; 4 percent gives 1040.00 with source, effective date and reviewer shown; a second 3 percent gives 1071.20; Remove restores 1040.00; reload keeps the remaining factor."],
    limits: [
      "Upward factors only; no automatic index lookup.",
      "Escalated amounts are composed with conversion, adjustments and tax in one stated order only when a quote is sealed (E-13); the escalation section shows its own total.",
      "The date fields keep their last value after a save (cosmetic).",
    ],
  },

  "E-13": {
    title: "Quote approval and issue", state: "verified", pkg: PKG("e13-sealed-quote"), harness: "e13-sealed-quote",
    acceptance: "Issued estimate freezes rates, quantities, exclusions and revision.",
    priorState: "gap",
    summary: "Issuing a quote already froze its lines, quantities, rates and supplier book hashes. It now also requires a named approver, an explicit exclusions list and a revision label, composes ONE estimate total in a fixed order (escalation, currency conversion, discount, contingency, margin, then tax once), and seals the approval, exclusions, the composed total and the exact adjustment, escalation and conversion sets under a content hash through the shared delivery record (saved draft, reviewed estimate, issued deliverable). The sealed quote, its PDF and its handover print one reconciling breakdown whose lines add to the sealed total. In the browser AUD 1000.00 and USD 200.00 compose to AUD 1574.06 (1300.00 before escalation, +52.00 escalation, -135.20 discount, +60.84 contingency, +153.32 margin, +143.10 tax once); the seal verifies after a reload, and editing one byte of a frozen escalation in storage makes the check fail.",
    changed: [
      "`src/studio/pricing/estimateComposition.ts` (new): the composed estimate, its breakdown rows and an independent re-derivation.",
      "`src/studio/pricing/quoteSeal.ts` (new): canonical JSON, the seal, the content hash and `verifyIssuedQuote`; `src/studio/pricing/quoteRecord.ts`: optional `seal` on a quote.",
      "`src/studio/pricing/quotePdf.ts`: `issueQuote` takes an optional seal; a sealed PDF prints the breakdown, exclusions, approval, hash and 'integrity, not identity'; an unsealed PDF is unchanged (text golden generated from the HEAD file). `src/studio/pricing/quoteHandover.ts` includes the seal when present.",
      "`src/studio/pricing/PriceBookPanel.tsx`: approve-and-seal form, the shared breakdown table and a live seal check. `src/studio/pricing/estimateAdjustments.ts` and `src/studio/pricing/currencyConversion.ts` export the shared integer helpers.",
    ],
    code: ["src/studio/pricing/estimateComposition.ts", "src/studio/pricing/estimateComposition.test.ts", "src/studio/pricing/quoteSeal.ts", "src/studio/pricing/quoteSeal.test.ts", "src/studio/pricing/quoteRecord.ts", "src/studio/pricing/quotePdf.ts", "src/studio/pricing/quoteHandover.ts", "src/studio/pricing/PriceBookPanel.tsx"],
    suites: [{ name: "estimateComposition and quoteSeal", log: "tests/seal-and-composition.log", note: "estimateComposition.test.ts and quoteSeal.test.ts" }],
    red: ["One changed byte in the frozen sets failed assertDeliveryContentIntact (red when the hash excluded the frozen sets).", "Tax on the unadjusted amount, converting the pre-escalation amount, omitting the converted escalation line, printing legacy totals on a sealed quote, and altering the unsealed layout each failed their test."],
    browser: ["Two currencies stay separate (AUD 1210.81 and USD 242.17) until a target currency is chosen; Mark as issued stays disabled until approver and exclusions are filled; the issued quote shows approval, exclusions, order, frozen sets, SHA-256 and 'Seal verified'; same hash after a reload; a stored byte edited then shows 'Seal check failed: The sealed content no longer matches its hash.'"],
    limits: [
      "The seal is integrity, not identity: it proves the content has not changed since approval, not who approved it. The approver is a typed name; there is no signature or account.",
      "The composed total is the price-book total. The quantity-surveying cost plan is a separate calculator that taxes per component and is not mixed into it.",
      "The earlier E-03 browser harness presses Mark as issued without an approval and would now fail if re-run; its commit-pinned verifier is unaffected. E-03's step file is the record for that older flow.",
      "Quotes issued before this change carry no seal and say so.",
    ],
  },

  "E-07": {
    title: "Supplier quote comparison", state: "verified", pkg: PKG("e07-supplier-comparison"), harness: "e07-supplier-comparison",
    acceptance: "Equal specifications compare landed cost and exclusions.",
    priorState: "gap",
    summary: "A comparison holds one specification (description, quantity, unit). Supplier quotes are typed against it with rate, quoted quantity and unit, currency, charges, tax basis, validity, source reference and exclusions that may carry the estimator's own allowance. A quote for a different quantity or unit, or in a currency with no reviewed conversion, is listed as not comparable with the reason and is never scaled or guessed. Landed cost is quantity x rate (half up) plus every charge with tax once; exclusions stay visible, quotes with different exclusions are labelled not like for like, and expired quotes cannot be the recommended lowest. In the browser 20 posts: Supplier A 473.00 payable; Supplier B 352.00 payable (lowest as quoted) but 489.50 once its unloading (40.00) and delivery (85.00) exclusions are allowed for, so A is lowest adjusted; a quote for 18 and a USD quote are reported not comparable.",
    changed: [
      "`src/studio/pricing/supplierComparison.ts` (new): add, remove and compare.",
      "`src/studio/pricing/SupplierComparisonSection.tsx` (new, one card per quote) and a mount in `src/studio/pricing/PriceBookPanel.tsx`; `src/studio/pricing/priceBooks.css` facts grid.",
      "`src/studio/pricing/priceBooks.ts`: optional `comparisons` on the library.",
    ],
    code: ["src/studio/pricing/supplierComparison.ts", "src/studio/pricing/supplierComparison.test.ts", "src/studio/pricing/SupplierComparisonSection.tsx", "src/studio/pricing/priceBooks.ts", "src/studio/pricing/PriceBookPanel.tsx"],
    suites: [{ name: "supplierComparison", log: "tests/comparison-suite.log", note: "supplierComparison.test.ts" }],
    red: ["Dropping the quantity check, ignoring exclusions in like-for-like, ranking expired quotes and dropping charges from landed cost each failed their tests."],
    browser: ["Comparison for 20 ea; A 473.00, B 352.00 and 489.50 adjusted with 'Exclusions differ: these quotes are NOT like for like'; lowest payable B, lowest adjusted A; quote C (18 ea) and D (USD, no conversion) listed as not comparable and not ranked; the comparison survives a reload and removing B leaves A, C and D stored."],
    limits: [
      "Quotes are typed in; there is no supplier upload or parsing.",
      "Freight is whatever charge lines the estimator enters; there is no per-unit freight model.",
      "A comparison is not carried into an issued quote or the sealed total.",
      "Adjusted figures use only the allowances the estimator types; an exclusion with no allowance stays unpriced and is labelled.",
      "A first layout (an eight-column table) was unreadable at 1280 wide and was replaced by one card per quote before the final captures.",
    ],
  },

  "B-03": {
    title: "Save As and duplicate", state: "partial", pkg: PKG("b03-duplicate-price-books"), harness: "b03-duplicate-price-books",
    acceptance: "Copy gets new identity without sharing mutable records.",
    priorState: "gap",
    summary: "Duplicate project already created a new project identity with independent copies of the saved record, exact source drawings and evidence photos (checkpoint project-duplicate-isolation, 541e0ef4). It now also copies the project's price library (books, revisions, priced lines, material mappings, stock rules and reviewed conversions, adjustments, escalations and comparisons) under the new project identity; issued quotes and the last-apply undo record describe the source project and stay with it. In the browser a project with a price book and one priced line was duplicated from the project library: the copy has its own library with the same book and line, the source library is byte-identical afterwards, adding a second line to the copy leaves the source at one line, and both survive a reload and switching back.",
    changed: [
      "`src/studio/pricing/projectDuplicatePriceBooks.ts` (new): copy under the new id, never overwrite an existing target, remove only the duplicate's library on a failed duplication.",
      "`src/studio/ProjectLibrary.tsx`: the duplicate flow copies the price library after the source assets, cleans up on failure, and the notice and note text name price books.",
    ],
    code: ["src/studio/pricing/projectDuplicatePriceBooks.ts", "src/studio/pricing/projectDuplicatePriceBooks.test.ts", "src/studio/ProjectLibrary.tsx"],
    suites: [{ name: "price-book duplicate, project registry, pricing", log: "tests/suites.log", note: "projectDuplicatePriceBooks.test.ts, projectRegistry.test.ts and fencingStock.test.ts" }],
    red: ["Letting the last-apply undo record travel with the copy failed the isolation test."],
    browser: ["Source: 1 book, 1 priced line (QA-POST x 2). Duplicate creates 'New project copy' with a new id and the same book and line; the source library bytes are unchanged; a second line added in the copy leaves the source at 1 line; reload and switching back keep both."],
    limits: [
      "Partial: other module workspaces (BOM state, recipes, project materials, industry drafts, architect) and assistant conversations are still not copied, as the project library states.",
      "Issued quotes and the undo record are deliberately not copied.",
      "No 'Save As' naming dialog: the copy is named '<name> copy'.",
    ],
  },

  "B-08": {
    title: "Recycle bin", state: "partial", pkg: PKG("b08-recycle-bin"), harness: "b08-recycle-bin",
    acceptance: "Accidental removal is recoverable with links and history intact.",
    priorState: "gap",
    summary: "Whole projects can be moved to a recycle bin from the project library. Binning only flags the registry entry: the saved record, price books, other module records and source files are untouched, and the project disappears from Active, Archived and the assistant's project list. Restore returns the registry to its exact previous bytes. Permanent delete is a separate step that needs the project to be in the bin and its exact name typed; it removes the source drawings and evidence photos first, then the module records by exact project id, the shelf copy and the registry entry last (a failed asset removal leaves the project in the bin for a retry). In the browser a project with a priced worksheet was binned, restored with the registry byte-identical and the worksheet intact, binned again, refused while the typed name was wrong, and then deleted; 7 stored records were removed and the other project was untouched.",
    changed: [
      "`src/studio/projectRecycleBin.ts` (new): move, restore, permanent delete and the library views.",
      "`src/studio/projectRegistry.ts`: optional `deletedAt` on a registry entry, kept through parse and save. `src/studio/assistant/projectSwitch.ts`: binned projects are hidden from the assistant's lists and tabs.",
      "`src/studio/ProjectLibrary.tsx`: the Recycle bin view, Move to bin, Restore and the Delete permanently review with the typed-name confirmation.",
    ],
    code: ["src/studio/projectRecycleBin.ts", "src/studio/projectRecycleBin.test.ts", "src/studio/projectRegistry.ts", "src/studio/assistant/projectSwitch.ts", "src/studio/ProjectLibrary.tsx"],
    suites: [{ name: "projectRecycleBin", log: "tests/recycle-bin-suite.log", note: "projectRecycleBin.test.ts, projectRegistry.test.ts and projectSwitch.test.ts" }],
    red: ["Matching keys by prefix (job-1 would delete job-10's records), removing the typed-name check and removing the must-be-in-the-bin check each failed their tests."],
    browser: ["Bin, restore (registry bytes identical, worksheet intact at 2 ea x 18.50 = AUD 37.00), bin again; the confirm button stays disabled for a wrong-case name; permanent delete removes 7 stored records; the other project stays open and untouched."],
    limits: [
      "Partial: projects only. There is no bin for individual priced lines, sheets or drawings.",
      "No automatic retention period or purge.",
      "The browser run did not exercise real IndexedDB drawings or photos (unit-tested with fakes; the seeded project had none).",
      "Only per-project keys of the form xray:<module>:v<N>:<project id> are removed; anything stored under another naming scheme is not.",
    ],
  },

  "B-14": {
    title: "Migration and retention", state: "partial", pkg: PKG("b14-migration-audit"), harness: "b14-migration-audit",
    acceptance: "Older supported backups upgrade with a reversible audit record.",
    priorState: "partial",
    summary: "The register's remaining boundary was that migration is not reversible and produces no audit record. When a project loaded from the legacy (schema 1) record is first saved as the current record, an audit entry is written BEFORE the write (and the save is refused if it cannot be stored): kind, schema 1 to 2, time, the original key, the original bytes' SHA-256 and size, and the result's SHA-256 and revision, marked applied once the verified write completes. The original bytes are never rewritten. Reversal removes the new record only if the original still matches its SHA-256 and the project was not edited since; later edits are archived byte for byte and only discarded on an explicit confirmation; discarding the original needs the typed phrase 'discard original' and ends reversibility. Entries survive clearing the project. In the browser a legacy record was loaded through the migration, the first save wrote the entry with a SHA-256 equal to an independently computed hash of the exact original bytes, and Reverse latest upgrade marked it reversed with the original bytes unchanged.",
    changed: [
      "`src/studio/persistence/migrationAudit.ts` (new): begin, mark applied, read, reverse, discard.",
      "`src/studio/persistence.ts`: the first current-record write of a legacy-loaded project is audited first and marked applied after the verified write.",
      "`src/studio/persistence/MigrationAuditPanel.tsx` (new) and a mount in `src/studio/ProjectLibrary.tsx`: the history with Reverse latest upgrade and the confirmed discard.",
    ],
    code: ["src/studio/persistence/migrationAudit.ts", "src/studio/persistence/migrationAudit.test.ts", "src/studio/persistence/MigrationAuditPanel.tsx", "src/studio/persistence.ts", "src/studio/ProjectLibrary.tsx"],
    suites: [{ name: "migrationAudit", log: "tests/migration-audit-suite.log", note: "migrationAudit.test.ts and persistence.test.ts" }],
    red: ["Skipping the original-bytes check, skipping the later-edits guard and not blocking the save when the audit cannot be written each failed their test."],
    browser: ["Legacy v1 record seeded in storage and loaded through the migration; the first save wrote one applied entry (schema 1 to 2, original SHA-256 matching an independent hash of the exact bytes); the v1 bytes were untouched; Reverse latest upgrade left the v2 record removed, the entry marked reversed and the project loading from the original again."],
    limits: [
      "Partial: the acceptance speaks of backups. Only the main project record's schema 1 to 2 upgrade is audited; backup-archive restore and per-module records are not.",
      "Reversal applies to the open project's main record; there is no retention period for the kept original (it is discarded only on explicit confirmation).",
      "The panel's padding is tighter than its neighbours (cosmetic).",
    ],
  },

  "B-02": {
    title: "Automatic save feedback", state: "partial", pkg: PKG("b02-price-book-save-feedback"), harness: "b02-save-feedback",
    acceptance: "Saved appears only after durable storage succeeds.",
    priorState: "partial",
    summary: "The register's remaining boundary was per-module records. The price-book library now reads its write back and restores the previous copy if the stored bytes differ, and the panel shows one visible state: Saving, 'Saved to this device | library revision N | time UTC' only after a confirmed write, or 'Not confirmed saved ... your previous saved copy is unchanged' with a Retry save that re-attempts the same change. In the browser a quota failure and then a silently dropped write both show Not confirmed saved with nothing stored (the readback catches the dropped write), and after storage recovers Retry saves the line, says Saved and keeps it after a reload. The failure text appears once, and the panel's stale 'no tax, freight, waste, markup or currency conversion is added' sentence was replaced by one that points to the sections that add them.",
    changed: [
      "`src/studio/pricing/priceBooks.ts`: `persistPriceBooks` verifies the write by reading it back and restores the previous copy on a mismatch.",
      "`src/studio/pricing/priceBookSaveState.ts` (new) and `src/studio/pricing/PriceBookPanel.tsx`: the visible save state, Retry save, and the corrected worksheet sentence.",
    ],
    code: ["src/studio/pricing/priceBookSaveState.ts", "src/studio/pricing/priceBookSaveFeedback.test.ts", "src/studio/pricing/priceBooks.ts", "src/studio/pricing/PriceBookPanel.tsx"],
    suites: [{ name: "priceBookSaveFeedback", log: "tests/save-feedback-suite.log", note: "priceBookSaveFeedback.test.ts, priceBooks.test.ts and priceBookRevision.test.ts" }],
    red: ["Removing the readback failed the dropped-write and altered-write tests; removing the restore failed the altered-write test."],
    browser: ["Normal import shows Saved revision 1; storage throwing QuotaExceededError shows Not confirmed saved with nothing stored; storage silently dropping writes still shows Not confirmed saved; after storage recovers Retry saves revision 2, the review form closes and the line survives a reload; the failure text appears exactly once."],
    limits: [
      "Partial: only the price-book library has this status. Other module records (BOM, recipes, industry drafts, architect) keep their existing feedback; no production or native build was exercised.",
      "The saved time is UTC from the page clock.",
    ],
  },

  "E-14": {
    title: "Cost-to-complete and variations", state: "partial", pkg: PKG("e14-cost-control"), harness: "e14-cost-control",
    acceptance: "Approved changes reconcile original budget to current forecast.",
    priorState: "gap",
    summary: "Against a sealed issued quote (E-13) whose frozen composed total is the original budget, the estimator can propose a variation (signed amount, reason, source), decide it (approved or rejected, by a named person with a source) and record each cost to date (amount, date, source). Each is an append-only event that cites the quote's content hash; the issued quote is never edited and is byte-identical afterwards. Approved total = original budget + approved variations; cost to complete = approved total - cost to date; proposed and rejected variations are shown and not counted; an overrun gives a negative cost to complete with a warning. In the browser a sealed quote of AUD 1100.00 plus an approved 200.00 variation is 1300.00 with 450.00 spent and 850.00 to complete; an approved -50.00 credit and a rejected 900.00 variation give 1250.00 approved and 800.00 to complete, kept after a reload; a further 1000.00 cost gives -200.00 and the warning.",
    changed: [
      "`src/studio/pricing/costControl.ts` (new): propose, decide and record events, the reconciliation and its independent re-derivation; only an intact sealed quote can be a baseline.",
      "`src/studio/pricing/CostControlSection.tsx` (new) and a mount in `src/studio/pricing/PriceBookPanel.tsx`.",
      "`src/studio/pricing/priceBooks.ts`: optional append-only `costControl` events with cross-reference rules (a sealed quote and its exact hash, a decision follows its proposal and happens once) and a persistence guard against removing or editing earlier events.",
    ],
    code: ["src/studio/pricing/costControl.ts", "src/studio/pricing/costControl.test.ts", "src/studio/pricing/CostControlSection.tsx", "src/studio/pricing/priceBooks.ts", "src/studio/pricing/PriceBookPanel.tsx"],
    suites: [{ name: "costControl", log: "tests/cost-control-suite.log", note: "costControl.test.ts" }],
    red: ["Counting proposed variations as approved, computing cost to complete from the original instead of the approved total, skipping the seal check, allowing a second decision and removing the append-only guard each failed their test."],
    browser: ["Sealed quote Q-E14-1 of AUD 1100.00 through the real quote flow; Extra gate proposed (200.00, not counted) then approved by a named person with a source; cost 450.00 recorded; approved total 1300.00, cost to complete 850.00; credit -50.00 approved and Rock excavation 900.00 rejected (shown, not counted): approved total 1250.00, cost to complete 800.00; the stored issued quote is byte-identical before and after; reload keeps everything; a further 1000.00 cost gives -200.00 and 'Cost to date is above the approved total'."],
    limits: [
      "Partial: the acceptance speaks of the current forecast. This reconciles the original budget to the approved budget and cost to date (cost to complete = approved total - cost to date); there is no typed forecast of the final cost (cost to date plus an estimate to complete), so no forecast variance is shown.",
      "Only a sealed quote can be a baseline; quotes issued before sealing have no frozen total and are refused.",
      "Amounts are typed, not taken from an accounting system; there is no invoice import.",
      "Variations and costs are in one currency of the sealed total at a time; there is no cross-currency roll-up.",
      "Events are append-only: a wrong entry is corrected by a new event, not edited.",
    ],
  },
  "E-15": {
    title: "Preliminaries and site allowances", state: "partial", pkg: PKG("e15-preliminaries"), harness: "e15-preliminaries",
    acceptance: "Time-related and site-wide costs are built up separately from measured rates and carry into the estimate without double counting.",
    priorState: "gap",
    summary: "The estimator types preliminaries and site allowances (site establishment, scaffolding, craneage, supervision, waste) apart from the measured rates. A fixed item is one amount; a time-related item is a weekly rate times weeks, rounded up to the cent. Every figure, tax basis and source is typed; nothing is defaulted. Each item must declare it is not already inside a measured rate, a repeated item is refused, and an item named like a measured worksheet line is refused. In the composed estimate they enter after escalation and conversion (typed at today's prices, so not escalated) and before discount, contingency, margin and tax, which then apply once to measured lines plus preliminaries. The unit test with the E-13 measured example still gives 1574.06 without them and 2156.18 with a 500.00 fixed item. In the browser a 1000.00 measured line plus 500.00 fixed and 1200.00 x 2.5 weeks supervision gives 3500.00 preliminaries, tax 450.00 once and a total of 4950.00; both refusals show their reason; a reload keeps the items; removing the supervision gives 1650.00.",
    changed: [
      "`src/studio/pricing/preliminaries.ts` (new): add and remove typed items, the weekly-rate-times-weeks amount rounded up, and the duplicate and measured-line refusals.",
      "`src/studio/pricing/PreliminariesSection.tsx` (new) and a mount in `src/studio/pricing/PriceBookPanel.tsx`.",
      "`src/studio/pricing/estimateComposition.ts`: preliminaries enter as their own components after escalation and conversion and before discount; the breakdown and the independent re-check include them; groups without them are byte-identical.",
      "`src/studio/pricing/priceBooks.ts`: optional typed `preliminaries` in the library schema.",
    ],
    code: ["src/studio/pricing/preliminaries.ts", "src/studio/pricing/preliminaries.test.ts", "src/studio/pricing/PreliminariesSection.tsx", "src/studio/pricing/estimateComposition.ts", "src/studio/pricing/priceBooks.ts", "src/studio/pricing/PriceBookPanel.tsx"],
    suites: [{ name: "preliminaries", log: "tests/preliminaries-suite.log", note: "preliminaries.test.ts" }],
    red: ["Rounding the weekly-rate amount down, dropping the measured-line double-count check, double counting the preliminaries in the composition and accepting an unconfirmed not-in-measured-rates declaration each failed their test."],
    browser: ["Measured 1000.00; Site establishment fixed 500.00 and Site supervision 1200.00 x 2.5 weeks = 3000.00 added with sources and tax; a repeated name and the measured line name are refused with their reasons and nothing is added; the breakdown shows Subtotal 1000.00, Preliminaries and site allowances 3500.00, tax 450.00 once, total 4950.00 and reconciles; reload keeps both items; removing the supervision gives 1650.00."],
    limits: [
      "Partial: items are typed amounts or a weekly rate times weeks. There is no build-up of a preliminary from measured quantities or as a percentage of measured cost, and E-08 build-ups are not linked.",
      "A sealed quote and its PDF show preliminaries as one merged line per currency and tax group, not each item.",
      "Preliminaries are not escalated: they are typed at the prices of the day. An escalation factor never raises them.",
      "Only two-decimal amounts. A preliminary in another currency converts only through a reviewed conversion, like any other component.",
      "The quantity surveying cost plan is a separate calculator and does not include these items.",
    ],
  },
  "E-11": {
    title: "Tender alternates and scenarios", state: "verified", pkg: PKG("e11-scenarios"), harness: "e11-scenarios",
    acceptance: "Base and options compare without altering the accepted baseline.",
    priorState: "partial",
    summary: "A tender option or alternate is a named scenario of extra priced lines and omitted base lines, with a reason and a source. It is never written into the worksheet: it is evaluated in memory through the same composeEstimate (escalation, conversion, discount, contingency, margin, tax once), so its total equals the estimate with those lines really in the worksheet; the unit test with the E-13 example gives 1574.06 for the base and 2179.46 with five more items, equal to the real worksheet's composed groups step for step. Each scenario is shown against the base per currency and tax group. Only an accepted scenario moves the accepted total, and all accepted scenarios are applied together through one estimate, not as a sum of separate deltas. A decision is made once and a decided scenario cannot be removed or changed. In the browser a base of AUD 1100.00 with an option (+550.00 to 1650.00) and an alternate (-770.00 to 330.00): accepting the option and rejecting the alternate gives an accepted total of 1650.00 while the base stays 1100.00, the saved worksheet is byte-identical before and after, and a reload keeps the decisions.",
    changed: [
      "`src/studio/pricing/scenarios.ts` (new): add, decide and remove scenarios, derive a library in memory and compare every scenario and the accepted set through composeEstimate.",
      "`src/studio/pricing/ScenariosSection.tsx` (new) and a mount in `src/studio/pricing/PriceBookPanel.tsx`.",
      "`src/studio/pricing/priceBooks.ts`: optional `scenarios` in the library schema with a missing-rate check, and a persistence guard that a decided scenario cannot be removed or edited.",
    ],
    code: ["src/studio/pricing/scenarios.ts", "src/studio/pricing/scenarios.test.ts", "src/studio/pricing/ScenariosSection.tsx", "src/studio/pricing/priceBooks.ts", "src/studio/pricing/PriceBookPanel.tsx"],
    suites: [{ name: "scenarios", log: "tests/scenarios-suite.log", note: "scenarios.test.ts" }],
    red: ["Counting proposed scenarios in the accepted total, ignoring omitted lines, allowing a second decision and removing the decided-scenario persistence guard each failed their test."],
    browser: ["Base AUD 1100.00; option Extra run adds 5 items (1650.00, change +550.00) and alternate Smaller run omits the base line and adds 3 (330.00, change -770.00), each with reason and source; the accepted total is still 1100.00 and the worksheet bytes are unchanged; Accept Extra run and Reject Smaller run by a named person with a source give an accepted total of 1650.00 (550.00) with the base at 1100.00; a decided scenario has no decision buttons; a reload keeps both decisions and the unchanged worksheet."],
    limits: [
      "A scenario changes lines only (added rates with quantities, omitted base lines). It does not change quantities of base lines, rates, adjustments, escalation or preliminaries.",
      "Scenarios are not part of a sealed quote or its PDF; an accepted scenario does not itself raise a quote or create a variation.",
      "A scenario whose omitted base line was later removed shows the problem and no figure.",
      "Verified in the live development browser at desktop 1280x800 and tablet 834x1112 only: no production-built or native acceptance is claimed, and Jev review is pending.",
    ],
  },
};
