# E-05 — Unit and pack normalization

**Status:** Source implementation is integrated and covered by the standard source suite. The E-05 A–Z row remains open until the pricing flow is verified in an integrated browser journey.

## Criterion

E-05 acceptance: “Each/metre/square-metre/pack conversion shows its dimensional basis.” New material-to-rate mappings now use explicit, dimension-aware conversions and show the arithmetic basis in the mapping row, saved priced line, and worksheet CSV.

## Changes

- Added exact decimal/rational conversion for supported each, length, and area units in `src/studio/pricing/unitNormalization.ts`. Unknown units and cross-dimension conversions fail closed.
- Pack conversions require user-entered contents and unit; contents are not inferred from supplier text. Supplier unit text is retained as imported. Supplier pack quantities require explicit whole-pack round-up.
- New BOM mappings save a versioned normalization record; sync derives the supplier-unit quantity from the source material quantity and the pinned rate row. Linked worksheet records retain the normalization metadata. Existing factor-only records remain distinguishable as legacy and are not silently rewritten; the UI calls for review and re-save to establish a dimensional basis.
- The material-pricing UI replaces its free-form factor input with an arithmetic preview, explicit pack-content inputs, purchase-rounding control, and blocked-save messages. The worksheet and CSV display the saved basis.

## Changed paths

- `C:\repos\xray-engine\src\studio\pricing\unitNormalization.ts` (new conversion module)
- `C:\repos\xray-engine\src\studio\pricing\unitNormalization.test.ts` (new synthetic tests)
- `C:\repos\xray-engine\src\studio\pricing\PriceBookPanel.tsx`
- `C:\repos\xray-engine\src\studio\pricing\priceBooks.ts`
- `C:\repos\xray-engine\src\studio\pricing\priceBooks.css`
- `C:\repos\xray-engine\src\studio\pricing\bomPricing.ts`
- `C:\repos\xray-engine\src\studio\pricing\bomPricing.test.ts` (updated legacy CSV assertion)
- `C:\repos\xray-engine\src\studio\industries\quantity-surveying\QuantityReportView.test.ts` (includes the new helper in its temporary dependency bundle)

## Verification

- Focused price-book and BOM tests, including the package-label follow-up: **22 passed, 0 failed**. See `focused-tests.log` and `focused-tests.exit-code.txt`.
- `src/studio/pricing/unitNormalization.test.ts` is included in `scripts/src-test-files.json`. After integrating all parallel slices, the full source suite passed **2,521 tests, 0 failed**.
- Full `npm run typecheck`: exit 0. See `typecheck.log` and `typecheck.exit-code.txt`.
- `git diff --check`: clean. See `diff-check.log` and `diff-check.exit-code.txt`.
- Synthetic cases cover each aliases, mm-to-m, square metres, explicitly sized material and supplier packs, pack round-up arithmetic, raw supplier-unit retention, unknown units, incompatible dimensions, normalization persistence, and CSV basis output.

## Limits and integration notes

- The browser check covered the app shell and A–Z page only. It did not exercise pricing controls, saving, reload, or the supplier CSV display; E-05 stays open until that journey is checked.
- Supported direct units are explicitly enumerated: each aliases; metres, centimetres and millimetres; square metres, square centimetres and square millimetres. Named package aliases are listed in the cross-review follow-up below. Volume, mass, feet, arbitrary supplier unit codes, and package descriptions such as “box of 12” are not inferred or converted.
- Historical factor-only mappings remain on their previous factor calculation for backward compatibility and are marked for review in the UI and CSV. The new normalizer does not silently rewrite them; re-saving through the UI requires a supported compatible basis and explicit pack contents where needed.
- No catalogue, LEDGER, or customer file was changed. All fixtures are synthetic.

## Cross-review follow-up: common supplier package labels

- Added explicit package-unit labels including box/boxes, roll/rolls, coil/coils, bundle/bundles, carton/cartons, case/cases, bag/bags, bale/bales, pallet/pallets, crate/crates, drum/drums, sack/sacks, reel/reels, spool/spools, packet/packets and common abbreviations. These labels only open the pack-contents controls; they do not imply a size. The entered quantity and compatible each/length/area unit remain required.
- Raw supplier wording remains unchanged. Arbitrary phrases such as `box of 12` are still unsupported rather than parsed or guessed. Dimension mismatches still fail closed.
- Focused synthetic price-book/BOM/normalization tests pass **22/22**; the new unit-normalization test is now registered in the standard source suite, and the full source suite passes **2,521/2,521**. `npm run typecheck` exited **0** and scoped `git diff --check` passed.
- No integrated pricing browser journey was run, so visible control behavior and reload persistence remain unverified and E-05 acceptance stays open. Its earlier Jev review request returned an HTTP error; that was not an approval.
