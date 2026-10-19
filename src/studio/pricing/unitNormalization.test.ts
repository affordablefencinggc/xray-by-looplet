import test from "node:test";
import assert from "node:assert/strict";
import { appendPriceBookRevision, emptyPriceBookLibrary, priceRowSchema, pricedWorksheetCsv, type PriceImport } from "./priceBooks.ts";
import { setBomMapping, syncBomPricedLines } from "./bomPricing.ts";
import { isPackUnit, normalizeMaterialQuantity, type UnitNormalization } from "./unitNormalization.ts";

const explicit: UnitNormalization = { schema: "xray.unit-normalization/v1" };
const id = "00000000-0000-4000-8000-000000000071";
const now = "2026-10-19T00:00:00.000Z";

test("each, length and square-metre aliases preserve dimensions and show arithmetic", () => {
  const each = normalizeMaterialQuantity({ quantity: "12", materialUnit: "ea", supplierUnit: "each", normalization: explicit, rounding: "exact" });
  assert.equal(each.quantity, "12");
  assert.equal(each.dimension, "each");
  assert.match(each.basis, /12 ea .* = 12 each/);

  const length = normalizeMaterialQuantity({ quantity: "2400", materialUnit: "mm", supplierUnit: "m", normalization: explicit, rounding: "exact" });
  assert.equal(length.quantity, "2.4");
  assert.match(length.basis, /1 mm = 0.001 m/);

  const area = normalizeMaterialQuantity({ quantity: "3", materialUnit: "sqm", supplierUnit: "m²", normalization: explicit, rounding: "exact" });
  assert.equal(area.quantity, "3");
  assert.equal(area.dimension, "area");
});

test("material packs convert only from explicitly entered pack contents", () => {
  const result = normalizeMaterialQuantity({ quantity: "2", materialUnit: "pack", supplierUnit: "each",
    normalization: { schema: "xray.unit-normalization/v1", materialPackContents: { quantity: "100", unit: "each" } }, rounding: "exact" });
  assert.equal(result.quantity, "200");
  assert.match(result.basis, /1 pack = 100 each/);
  assert.throws(() => normalizeMaterialQuantity({ quantity: "2", materialUnit: "pack", supplierUnit: "each", normalization: explicit, rounding: "exact" }), /explicit contents/);
});

test("supplier pack size is explicit and purchase rounding is shown", () => {
  const input = { quantity: "13", materialUnit: "m", supplierUnit: "Pack", normalization: {
    schema: "xray.unit-normalization/v1" as const, ratePackContents: { quantity: "2.4", unit: "m" },
  } };
  assert.throws(() => normalizeMaterialQuantity({ ...input, rounding: "exact" }), /rounded up/);
  const result = normalizeMaterialQuantity({ ...input, rounding: "up" });
  assert.equal(result.quantity, "6");
  assert.equal(result.rounded, true);
  assert.match(result.basis, /13 m .* 2\.4 m\/Pack = 5\.416666667… \(65\/12\) Pack → 6 Pack \(rounded up\)/);
  assert.equal(isPackUnit(" Pack "), true);
});

test("common supplier package units need explicit contents and retain their label", () => {
  for (const label of ["box", "boxes", "roll", "coil", "bundle", "carton", "case", "bag", "pallet", "reel", "packet", "pkg"]) {
    assert.equal(isPackUnit(label), true, `${label} is package-shaped`);
    assert.throws(() => normalizeMaterialQuantity({ quantity: "1", materialUnit: "each", supplierUnit: label,
      normalization: explicit, rounding: "up" }), /explicit contents/, `${label} cannot imply its own pack size`);
  }

  const cartons = normalizeMaterialQuantity({ quantity: "3", materialUnit: "Cartons", supplierUnit: "ea",
    normalization: { schema: "xray.unit-normalization/v1", materialPackContents: { quantity: "12", unit: "each" } }, rounding: "exact" });
  assert.equal(cartons.quantity, "36");
  assert.match(cartons.basis, /1 Cartons = 12 each/);

  const rolls = normalizeMaterialQuantity({ quantity: "101", materialUnit: "m", supplierUnit: "Roll",
    normalization: { schema: "xray.unit-normalization/v1", ratePackContents: { quantity: "50", unit: "m" } }, rounding: "up" });
  assert.equal(rolls.quantity, "3");
  assert.match(rolls.basis, /1 Roll = 50 m/);
  assert.match(rolls.basis, /101 m .* = 2\.02 Roll → 3 Roll \(rounded up\)/);
  assert.throws(() => normalizeMaterialQuantity({ quantity: "1", materialUnit: "each", supplierUnit: "Roll",
    normalization: { schema: "xray.unit-normalization/v1", ratePackContents: { quantity: "50", unit: "m" } }, rounding: "up" }), /Cannot convert each materials to length/);
  assert.throws(() => normalizeMaterialQuantity({ quantity: "1", materialUnit: "each", supplierUnit: "box of 12",
    normalization: { ...explicit, ratePackContents: { quantity: "12", unit: "each" } }, rounding: "up" }), /not a supported/);
});

test("unknown units and incompatible dimensions fail closed", () => {
  assert.throws(() => normalizeMaterialQuantity({ quantity: "1", materialUnit: "box of 12", supplierUnit: "each", normalization: explicit, rounding: "exact" }), /not a supported/);
  assert.throws(() => normalizeMaterialQuantity({ quantity: "2", materialUnit: "each", supplierUnit: "m", normalization: explicit, rounding: "exact" }), /Cannot convert each materials to length/);
  assert.throws(() => normalizeMaterialQuantity({ quantity: "1", materialUnit: "m2", supplierUnit: "m", normalization: explicit, rounding: "exact" }), /Cannot convert area materials to length/);
  assert.throws(() => normalizeMaterialQuantity({ quantity: "1", materialUnit: "each", supplierUnit: "pack", normalization: explicit, rounding: "up" }), /explicit contents/);
});

test("price-book parsing preserves raw supplier unit wording", () => {
  const parsed = priceRowSchema.parse({ sourceLine: 2, stockCode: "X", description: "Pack nails", unit: "  Pack  ", rate: 9.5 });
  assert.equal(parsed.unit, "  Pack  ");
  assert.equal(isPackUnit(parsed.unit), true);
  const roll = priceRowSchema.parse({ sourceLine: 3, stockCode: "Y", description: "Wire", unit: "Supplier roll", rate: 35 });
  assert.equal(roll.unit, "Supplier roll");
  assert.equal(isPackUnit(roll.unit), false, "free-form marketing phrases are not guessed as a pack unit");
});

test("normalized conversion is persisted with the material line and CSV arithmetic basis", () => {
  const incoming: PriceImport = {
    metadata: { supplier: "Synthetic supplier", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: null, effectiveDate: "2026-10-19", sourceReference: "Synthetic normalization fixture" },
    source: { fileName: "synthetic-rates.csv", sizeBytes: 200, sha256: "c".repeat(64), delimiter: ",", headers: ["Description", "Unit", "Rate"],
      mapping: { stockCode: null, description: 0, unit: 1, rate: 2 } },
    rows: [{ sourceLine: 2, stockCode: "", description: "Synthetic board pack", unit: "Pack", rate: 15 }],
  };
  let library = appendPriceBookRevision(emptyPriceBookLibrary("synthetic-job"), incoming, "Synthetic book", null, () => id, now);
  library = setBomMapping(library, { key: "SYN-BOARD", bookId: id, bookRevision: 1, sourceLine: 2,
    normalization: { schema: "xray.unit-normalization/v1", ratePackContents: { quantity: "2.4", unit: "m" } }, rounding: "up" });
  const result = syncBomPricedLines(library, { commitRevision: 1, lines: [{ key: "SYN-BOARD", description: "Synthetic board", quantity: "13", unit: "m" }] },
    () => "00000000-0000-4000-8000-000000000072", now).library;
  const priced = result.worksheet[0];
  assert.equal(priced.quantity, "6");
  assert.deepEqual(priced.bom?.normalization, { schema: "xray.unit-normalization/v1", ratePackContents: { quantity: "2.4", unit: "m" } });
  assert.equal(priced.bom?.factor, undefined);
  assert.ok(pricedWorksheetCsv(result).includes("13 m × 1 m/m ÷ 2.4 m/Pack = 5.416666667… (65/12) Pack → 6 Pack (rounded up)"));
  assert.equal(result.books[0].revisions[0].rows[0].unit, "Pack", "supplier wording remains unchanged");
});
