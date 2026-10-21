import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { calculateQsCostPlan, canonicalQsJson, parseQsCostSnapshot, qsCostInputSchema, type QsCostInput } from "./qsRateBook.ts";

/**
 * E-08/E-09 guard. The golden file was produced by the engine BEFORE plant, yield and productivity were added.
 * Every field those add is optional, so a rate without them must keep producing these exact bytes.
 */
const GOLDEN = new URL("./fixtures/qs-frozen-snapshot.v1.json", import.meta.url);
const BOOK = "11111111-1111-4111-8111-111111111111";
const HASH = "a".repeat(64), GEOMETRY = "b".repeat(64);
function fixture(): QsCostInput {
  return qsCostInputSchema.parse({
    format: "xray.qs-cost-input/v1", projectId: "project-1", revision: 1,
    createdAt: "2026-09-19T04:00:00Z", createdBy: "Estimator", currency: "AUD",
    priceBooks: { schema: "xray.price-books/v1", jobId: "project-1", revision: 1, worksheet: [], books: [{
      id: BOOK, name: "Confirmed supplier", archived: false, revisions: [{ revision: 1, importedAt: "2026-09-01T00:00:00Z",
        metadata: { supplier: "Supplier A", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10, effectiveDate: "2026-09-01", sourceReference: "Quotation A-001" },
        source: { fileName: "supplier.csv", sha256: HASH, sizeBytes: 100, delimiter: ",", headers: ["Code", "Description", "Unit", "Rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } },
        rows: [{ sourceLine: 2, stockCode: "MAT", description: "Material", unit: "m", rate: 10 }, { sourceLine: 3, stockCode: "LAB", description: "Labour per measured metre", unit: "m", rate: 2 }],
      }],
    }] },
    rateBook: { format: "xray.qs-rate-book/v1", projectId: "project-1", revision: 1, rates: [{
      id: "wall-rate", revision: 1, description: "Measured wall", unit: "m",
      material: { bookId: BOOK, bookRevision: 1, sourceLine: 2 }, labour: { bookId: BOOK, bookRevision: 1, sourceLine: 3 },
      labourAssumption: "Supplier labour rate per measured metre, no productivity inference.", wastagePercent: "10", markupPercent: "20",
      createdAt: "2026-09-18T00:00:00Z", createdBy: "Estimator",
    }] },
    items: [{ itemId: "item-1", description: "Wall", quantity: "3", unit: "m", evidence: "unverified", rateId: "wall-rate", rateRevision: 1, optionId: null,
      binding: { format: "xray.qs-item-binding/v1", itemId: "item-1", projectId: "project-1", entityId: "wall-1", entityType: "wall-run",
        measuredQuantity: "3", unit: "m", entityGeometrySha256: GEOMETRY, sourceSha256: HASH, calibrationId: "cal-1", boundAt: "2026-09-18T00:00:00Z", boundBy: "Estimator" },
      entity: { entityId: "wall-1", entityType: "wall-run", geometrySha256: GEOMETRY, sourceSha256: HASH, calibrationId: "cal-1", unit: "m", measuredQuantity: "3" },
    }], options: [], activeOptionIds: [],
  });
}

function build() {
  const result = calculateQsCostPlan(fixture());
  assert.equal(result.ok, true, result.ok ? undefined : JSON.stringify(result.blockers));
  if (!result.ok) throw Error("No snapshot");
  return result.snapshot;
}
const NL = String.fromCharCode(10);
if (process.env.QS_WRITE_GOLDEN === "1") writeFileSync(GOLDEN, canonicalQsJson(build()) + NL);

test("a snapshot with no plant, yield or productivity is byte-identical to the frozen golden", () => {
  assert.equal(canonicalQsJson(build()) + NL, readFileSync(GOLDEN, "utf8"));
});
test("parseQsCostSnapshot accepts the frozen golden and re-serialises it unchanged", () => {
  const raw = JSON.parse(readFileSync(GOLDEN, "utf8"));
  const parsed = parseQsCostSnapshot(raw);
  assert.equal(canonicalQsJson(parsed) + NL, readFileSync(GOLDEN, "utf8"));
  assert.deepEqual(parsed.baseTotal, { materialMinor: 3300, labourMinor: 600, markupMinor: 780, netMinor: 4680, taxMinor: 468, totalMinor: 5148 });
});
test("the frozen golden carries no plant, yield or productivity keys", () => {
  const keys = new Set<string>();
  const walk = (value: unknown): void => { if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) { keys.add(k.toLowerCase()); walk(v); } };
  walk(JSON.parse(readFileSync(GOLDEN, "utf8")));
  for (const key of keys) assert.equal(/plant|yield|productivity|hoursperunit/.test(key), false, key);
});
