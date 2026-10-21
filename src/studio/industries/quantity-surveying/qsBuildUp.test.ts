import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateQsCostPlan, canonicalQsJson, parseQsCostSnapshot, qsCostInputSchema, qsRateRevisionSchema,
  type QsCostInput, type QsCostSnapshot,
} from "./qsRateBook.ts";
import { compareQsCostPlans } from "./qsDeltaComparison.ts";

/** Synthetic E-08/E-09 fixture: invented supplier rows, no customer data. */
const BOOK = "11111111-1111-4111-8111-111111111111";
const HASH = "a".repeat(64), GEOMETRY = "b".repeat(64);
function fixture(extra: Record<string, unknown> = {}, quantity = "3"): QsCostInput {
  return qsCostInputSchema.parse({
    format: "xray.qs-cost-input/v1", projectId: "project-1", revision: 1,
    createdAt: "2026-09-19T04:00:00Z", createdBy: "Estimator", currency: "AUD",
    priceBooks: { schema: "xray.price-books/v1", jobId: "project-1", revision: 1, worksheet: [], books: [{
      id: BOOK, name: "Confirmed supplier", archived: false, revisions: [{ revision: 1, importedAt: "2026-09-01T00:00:00Z",
        metadata: { supplier: "Supplier A", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10, effectiveDate: "2026-09-01", sourceReference: "Quotation A-001" },
        source: { fileName: "supplier.csv", sha256: HASH, sizeBytes: 100, delimiter: ",", headers: ["Code", "Description", "Unit", "Rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } },
        rows: [
          { sourceLine: 2, stockCode: "MAT", description: "Material", unit: "m", rate: 10 },
          { sourceLine: 3, stockCode: "LAB", description: "Labour per measured metre", unit: "m", rate: 2 },
          { sourceLine: 4, stockCode: "LAB-H", description: "Labour per hour", unit: "h", rate: 40 },
          { sourceLine: 5, stockCode: "PLANT-H", description: "Plant per hour", unit: "h", rate: 100 },
        ],
      }],
    }] },
    rateBook: { format: "xray.qs-rate-book/v1", projectId: "project-1", revision: 1, rates: [{
      id: "wall-rate", revision: 1, description: "Measured wall", unit: "m",
      material: { bookId: BOOK, bookRevision: 1, sourceLine: 2 }, labour: { bookId: BOOK, bookRevision: 1, sourceLine: 3 },
      labourAssumption: "Supplier labour rate per measured metre, no productivity inference.", wastagePercent: "10", markupPercent: "20",
      createdAt: "2026-09-18T00:00:00Z", createdBy: "Estimator", ...extra,
    }] },
    items: [{ itemId: "item-1", description: "Wall", quantity, unit: "m", evidence: "unverified", rateId: "wall-rate", rateRevision: 1, optionId: null,
      binding: { format: "xray.qs-item-binding/v1", itemId: "item-1", projectId: "project-1", entityId: "wall-1", entityType: "wall-run",
        measuredQuantity: quantity, unit: "m", entityGeometrySha256: GEOMETRY, sourceSha256: HASH, calibrationId: "cal-1", boundAt: "2026-09-18T00:00:00Z", boundBy: "Estimator" },
      entity: { entityId: "wall-1", entityType: "wall-run", geometrySha256: GEOMETRY, sourceSha256: HASH, calibrationId: "cal-1", unit: "m", measuredQuantity: quantity },
    }], options: [], activeOptionIds: [],
  });
}
const FULL = {
  yieldFactor: "1.05", labourHoursPerUnit: "0.5", labour: { bookId: BOOK, bookRevision: 1, sourceLine: 4 },
  plant: { pin: { bookId: BOOK, bookRevision: 1, sourceLine: 5 }, hoursPerUnit: "0.25", assumption: "One excavator hour per four measured metres." },
};
function snap(input: QsCostInput): QsCostSnapshot {
  const result = calculateQsCostPlan(input);
  assert.equal(result.ok, true, result.ok ? undefined : JSON.stringify(result.blockers));
  if (!result.ok) throw Error("No snapshot");
  return result.snapshot;
}
function blockedCodes(input: unknown) {
  const result = calculateQsCostPlan(input);
  assert.equal(result.ok, false);
  return result.ok ? [] : result.blockers.map(b => b.code);
}

test("yield, labour hours and plant reconcile exactly in integer cents", () => {
  // 3 m measured. Material: 3 x 1.05 x 1.10 = 3.465 units x 10 = 34.65. Labour: 3 x 0.5 = 1.5 h x 40 = 60.00.
  // Plant: 3 x 0.25 = 0.75 h x 100 = 75.00. Markup 20% of each net: 6.93 + 12.00 + 15.00 = 33.93.
  // Net = 34.65 + 60.00 + 75.00 + 33.93 = 203.58. GST 10% per component, half up: 3.47 + 0.69 + 7.20 + 9.00 = 20.36 (2036 cents).
  const value = snap(fixture(FULL));
  assert.deepEqual(value.baseTotal, { materialMinor: 3465, labourMinor: 6000, plantMinor: 7500, markupMinor: 3393, netMinor: 20358, taxMinor: 2036, totalMinor: 22394 });
  assert.equal(value.items[0].adjustedMaterialQuantity, "3.465");
  assert.equal(value.items[0].quantity, "3");
  assert.equal(value.items[0].plantSource?.sourceLine, 5);
  assert.equal(value.items[0].labourSource?.sourceLine, 4);
});

test("yield alone changes only the material quantity and keeps labour per measured unit", () => {
  const plain = snap(fixture()), withYield = snap(fixture({ yieldFactor: "2" }));
  assert.equal(withYield.baseTotal.labourMinor, plain.baseTotal.labourMinor);
  assert.equal(withYield.baseTotal.materialMinor, 6600);
  assert.equal(withYield.items[0].adjustedMaterialQuantity, "6.6");
  assert.equal("plantMinor" in withYield.baseTotal, false);
});

test("hours need a labour pin and an hourly supplier rate; plant needs an hourly supplier rate", () => {
  assert.equal(qsRateRevisionSchema.safeParse({ ...fixture().rateBook.rates[0], labour: null, labourHoursPerUnit: "0.5" }).success, false);
  assert.ok(blockedCodes(fixture({ labourHoursPerUnit: "0.5" })).includes("unit"), "per-metre labour rate with hours is a unit mismatch");
  assert.ok(blockedCodes(fixture({ plant: { ...FULL.plant, pin: { bookId: BOOK, bookRevision: 1, sourceLine: 2 } } })).includes("unit"));
  assert.equal(qsRateRevisionSchema.safeParse({ ...fixture().rateBook.rates[0], yieldFactor: "0" }).success, false);
});

test("a snapshot with plant round-trips and a tampered plant total is rejected", () => {
  const value = snap(fixture(FULL));
  const parsed = parseQsCostSnapshot(JSON.parse(canonicalQsJson(value)));
  assert.equal(canonicalQsJson(parsed), canonicalQsJson(value));
  const bad = JSON.parse(canonicalQsJson(value));
  bad.baseTotal.plantMinor += 1;
  assert.throws(() => parseQsCostSnapshot(bad), /reconcile/i);
  const noSource = JSON.parse(canonicalQsJson(value));
  delete noSource.items[0].plantSource;
  assert.throws(() => parseQsCostSnapshot(noSource), /reconcile/i);
});

test("a quantity change on a plant item still reconciles in the revision comparison", () => {
  const before = snap(fixture(FULL, "3")), after = snap({ ...fixture(FULL, "6"), revision: 2, createdAt: "2026-09-20T04:00:00Z" });
  const delta = compareQsCostPlans(before, after);
  assert.equal(BigInt(delta.rows[0].quantityMinor) + BigInt(delta.rows[0].rateMinor) + BigInt(delta.rows[0].scopeMinor), BigInt(after.acceptedTotal.totalMinor - before.acceptedTotal.totalMinor));
  assert.equal(delta.rows[0].rateMinor, 0, "unchanged rates attribute nothing to rate once plant is counted in the counterfactual");
});

test("GST rounds half-up per component on the 5 m build-up job, so 33.94 not 33.93 (exact working pinned)", () => {
  // Net components in cents for a 5 m wall: material 5775, labour 10000, plant 12500; markup 20% of each: 1155, 2000, 2500.
  // GST 10% per component, ROUND_HALF_UP (QS_COST_ROUNDING: component-extension, component-markup, markup-tax):
  //   material 577.50 -> 578, material markup 115.50 -> 116, labour 1000 + 200, plant 1250 + 250  => 3394.
  // The unrounded exact sum is 577.5 + 115.5 + 1000 + 200 + 1250 + 250 = 3393.0 (10% of net 33930). Two half-cents round up.
  const value = snap(fixture(FULL, "5"));
  assert.deepEqual(value.baseTotal, { materialMinor: 5775, labourMinor: 10000, plantMinor: 12500, markupMinor: 5655, netMinor: 33930, taxMinor: 3394, totalMinor: 37324 });
  const exactTaxTenthsOfCent = (5775 + 1155 + 10000 + 2000 + 12500 + 2500) * 10 / 100 * 10; // 33930 * 10% in tenths of a cent
  assert.equal(exactTaxTenthsOfCent, 33930);
  const perComponent = [5775, 1155, 10000, 2000, 12500, 2500].map(net => Math.floor((net * 10 * 2 + 100) / 200)); // half-up of net * 10 / 100
  assert.deepEqual(perComponent, [578, 116, 1000, 200, 1250, 250]);
  assert.equal(perComponent.reduce((a, b) => a + b, 0), value.baseTotal.taxMinor);
  assert.equal(value.baseTotal.taxMinor - value.baseTotal.netMinor / 10, 1, "per-component rounding is one cent above tax on the net total");
});
