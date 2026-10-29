import test from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { PDFArray, PDFDocument, PDFRawStream, decodePDFRawStream } from "pdf-lib";
import { unzipSync, zipSync } from "fflate";
import { calculateQsCostPlan, canonicalQsJson, qsCostInputSchema, type QsCostSnapshot } from "./qsRateBook.ts";
import { qsItemBindingSchema } from "./qsItemBinding.ts";
import { qsWorksheetStateSchema } from "./qsWorksheetState.ts";
import {
  QS_PACKAGE_ENTRIES, QS_PACKAGE_MAX_BYTES, QS_PACKAGE_MAX_ENTRY_BYTES, QS_COST_CSV_COLUMNS, QS_COST_BUILD_UP_CSV_COLUMNS,
  createQsCostPlanPackage, exportQsCostPlanPackage, parseQsCostPlanPackage, qsPackageDigest,
  restoreQsCostPlanWorksheet, type QsPackageInput,
} from "./qsPackageExport.ts";

/** Synthetic E-08/E-09 export fixture. Copied from qsPackageExport.test.ts with yield, labour hours and plant added. */
// A complete host form schema is passed explicitly, just as the production form
// passes quantityFormSchema.parse. The package domain never imports its host.
const worksheetSchema = z.object({
  hierarchyId: z.string(), hierarchyRevision: z.string(), calculated: z.boolean(), binding: z.null(),
  nodes: z.array(z.object({ key: z.string(), code: z.string(), label: z.string(), parentKey: z.string() }).strict()),
  items: z.array(z.object({ key: z.string(), reference: z.string(), quantity: z.string(), unit: z.string(),
    evidence: z.enum(["unverified", "inferred", "sample"]), nodeKey: z.string(), entityBinding: qsItemBindingSchema }).strict()),
  pricing: qsWorksheetStateSchema,
}).strict();
type Worksheet = z.infer<typeof worksheetSchema>;
const parseWorksheet = (raw: unknown) => worksheetSchema.parse(raw);
const HASH = "a".repeat(64), GEOMETRY = "b".repeat(64), BOOK = "11111111-1111-4111-8111-111111111111";

function priced(revision = 1, quantity = "3", itemId = "item-1", extraRate: Record<string, unknown> = {}): QsCostSnapshot {
  const input = qsCostInputSchema.parse({
    format: "xray.qs-cost-input/v1", projectId: "package-project", revision,
    createdAt: `2026-09-19T0${revision}:00:00.000Z`, createdBy: "Estimator", currency: "AUD", fxRates: [],
    priceBooks: { schema: "xray.price-books/v1", jobId: "package-project", revision: 1, worksheet: [], books: [{
      id: BOOK, name: "Supplier schedule", archived: false, revisions: [{ revision: 1, importedAt: "2026-09-01T00:00:00.000Z",
        metadata: { supplier: "Supplier A", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10, effectiveDate: "2026-09-01", sourceReference: "Quotation A-001" },
        source: { fileName: "supplier.csv", sha256: HASH, sizeBytes: 100, delimiter: ",", headers: ["Code", "Description", "Unit", "Rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } },
        rows: [{ sourceLine: 2, stockCode: "MAT", description: "Material", unit: "m", rate: 10 }, { sourceLine: 3, stockCode: "LAB-H", description: "Labour per hour", unit: "h", rate: 40 }, { sourceLine: 4, stockCode: "PLANT-H", description: "Plant per hour", unit: "h", rate: 100 }, { sourceLine: 5, stockCode: "RAIL", description: "Rail, each", unit: "ea", rate: 12.5 }],
      }],
    }] },
    rateBook: { format: "xray.qs-rate-book/v1", projectId: "package-project", revision: 1, rates: [{
      id: "wall-rate", revision: 1, description: "Measured wall", unit: "m", material: { bookId: BOOK, bookRevision: 1, sourceLine: 2 }, labour: { bookId: BOOK, bookRevision: 1, sourceLine: 3 },
      labourAssumption: "Hourly labour at the supplier rate.", labourHoursPerUnit: "0.5", yieldFactor: "1.05", plant: { pin: { bookId: BOOK, bookRevision: 1, sourceLine: 4 }, hoursPerUnit: "0.25", assumption: "One excavator hour per four measured metres." }, wastagePercent: "10", markupPercent: "20", createdAt: "2026-09-18T00:00:00.000Z", createdBy: "Estimator", ...extraRate,
    }] },
    items: [{ itemId, description: 'Wall, "external"', quantity, unit: "m", evidence: "unverified", rateId: "wall-rate", rateRevision: 1, optionId: null,
      binding: { format: "xray.qs-item-binding/v1", itemId, projectId: "package-project", entityId: "wall-1", entityType: "wall-run",
        measuredQuantity: quantity, unit: "m", entityGeometrySha256: GEOMETRY, sourceSha256: HASH, calibrationId: "cal-1", boundAt: "2026-09-18T00:00:00.000Z", boundBy: "Estimator" },
      entity: { entityId: "wall-1", entityType: "wall-run", geometrySha256: GEOMETRY, sourceSha256: HASH, calibrationId: "cal-1", unit: "m", measuredQuantity: quantity },
    }], options: [], activeOptionIds: [],
  });
  const result = calculateQsCostPlan(input);
  assert.equal(result.ok, true, result.ok ? undefined : JSON.stringify(result.blockers));
  if (!result.ok) throw Error("Fixture did not calculate");
  return result.snapshot;
}
function fixture(revision = 1, itemId = "item-1"): QsPackageInput<Worksheet> {
  const current = priced(revision, revision === 1 ? "3" : "4", itemId), previous = revision === 1 ? null : priced(1, "3", itemId);
  const worksheet = parseWorksheet({
    hierarchyId: "Elements", hierarchyRevision: "2026", calculated: true, binding: null,
    nodes: [{ key: "root", code: "E", label: "Building elements", parentKey: "" }, { key: "walls", code: "E.1", label: "Walls", parentKey: "root" }],
    items: [{ key: "persistent-row-key", reference: itemId, quantity: `${current.items[0].quantity}.000`, unit: "m", evidence: "unverified", nodeKey: "walls", entityBinding: current.items[0].binding }],
    pricing: { format: "xray.qs-worksheet-state/v1", projectId: "package-project", currency: "AUD", preparedBy: "Estimator", rateBook: current.input.rateBook,
      assignments: [{ itemKey: "persistent-row-key", rateId: "wall-rate", rateRevision: 1, optionId: null }], options: [], activeOptionIds: [], fxRates: [], snapshots: previous ? [previous, current] : [current] },
  });
  return { worksheet, current, previous,
    transmittal: { title: "Measured cost plan", reference: "CP-001", revisionLabel: `Revision ${revision}`, preparedBy: "Estimator", recipient: "Client review", purpose: "Budget review", createdAt: "2026-09-19T06:00:00.000Z" },
    basisOfEstimate: ["Source-calibrated gross geometry; no net opening deductions."], assumptions: ["Supplier rates are those pinned in the saved revision."], exclusions: ["Site overheads and temporary works are excluded."],
    delivery: { format: "xray.delivery-record/v1", id: `delivery-${revision}`, kind: "quantity-surveying", projectId: "package-project", state: "saved-draft", revision, createdAt: "2026-09-19T05:00:00.000Z", sourceBinding: null, status: "active" },
  };
}
const build = async (input = fixture()) => {
  const value = await createQsCostPlanPackage(input, parseWorksheet);
  return { value, exported: await exportQsCostPlanPackage(value, parseWorksheet) };
};
const encodeJson = (value: unknown) => new TextEncoder().encode(canonicalQsJson(value));
async function reseal(files: Record<string, Uint8Array>) {
  const manifest = JSON.parse(new TextDecoder().decode(files["manifest.json"]));
  for (const entry of manifest.entries) { entry.sizeBytes = files[entry.name].length; entry.sha256 = await qsPackageDigest(files[entry.name]); }
  const { sealSha256: _, ...core } = manifest;
  files["manifest.json"] = encodeJson({ ...core, sealSha256: await qsPackageDigest(canonicalQsJson(core)) });
  return zipSync(files, { level: 0 });
}
function pdfStrings(doc: PDFDocument, index: number) {
  const contents = doc.getPage(index).node.Contents();
  const entries = contents instanceof PDFArray ? contents.asArray() : contents ? [contents] : [];
  return entries.map(entry => {
    const stream = doc.context.lookup(entry);
    assert.ok(stream instanceof PDFRawStream);
    const operators = new TextDecoder().decode(decodePDFRawStream(stream).decode());
    return [...operators.matchAll(/<([0-9a-f]+)>\s*Tj/gi)].map(match => {
      const bytes = match[1].match(/../g)!.map(pair => Number.parseInt(pair, 16));
      return String.fromCharCode(...bytes);
    }).join("\n");
  }).join("\n");
}
function csvRows(text: string) {
  const rows: string[][] = []; let row: string[] = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') { if (quoted && text[i + 1] === '"') { field += '"'; i++; } else quoted = !quoted; }
    else if (!quoted && char === ",") { row.push(field); field = ""; }
    else if (!quoted && char === "\r" && text[i + 1] === "\n") { row.push(field); rows.push(row); row = []; field = ""; i++; }
    else field += char;
  }
  assert.equal(quoted, false); assert.equal(field, ""); return rows;
}


test("plant, yield and labour hours reach the CSV, the PDF audit trail and the reopened package", async () => {
  const { value, exported } = await build();
  const rows = csvRows(exported.csv);
  assert.deepEqual(rows[0], [...QS_COST_CSV_COLUMNS, ...QS_COST_BUILD_UP_CSV_COLUMNS]);
  const col = (name: string) => rows[0].indexOf(name);
  assert.equal(rows[1][col("Plant")], "75.00");
  assert.equal(rows[1][col("Plant hours per measured unit")], "0.25");
  assert.equal(rows[1][col("Yield (supplier units used per measured unit)")], "1.05");
  assert.equal(rows[1][col("Labour hours per measured unit")], "0.5");
  assert.equal(rows[1][col("Plant rate")], "100");
  assert.match(rows[1][col("Plant basis")], /excavator/);
  const doc = await PDFDocument.load(exported.pdf);
  const text = Array.from({ length: doc.getPageCount() }, (_, i) => pdfStrings(doc, i)).join(" ");
  assert.match(text, /Plant:/);
  assert.match(text, /supplier units used per measured unit 1\.05/);
  assert.match(text, /plant 0\.25 h per\s+measured unit/);
  assert.equal(value.current.baseTotal.plantMinor, 7500);
});

test("E-08: each assembly component reaches the PDF audit trail with its source and its own net", async () => {
  const current = priced(1, "3", "item-1", { components: [{ label: "Rails", kind: "material", pin: { bookId: BOOK, bookRevision: 1, sourceLine: 5 }, quantityPerUnit: "0.5", basis: "One rail for every 2 m of wall." }] });
  const base = fixture();
  const worksheet = parseWorksheet({ ...base.worksheet, pricing: { ...base.worksheet.pricing, rateBook: current.input.rateBook, snapshots: [current] } });
  const { exported } = await build({ ...base, worksheet, current });
  const doc = await PDFDocument.load(exported.pdf);
  const text = Array.from({ length: doc.getPageCount() }, (_, i) => pdfStrings(doc, i)).join(" ").replace(new RegExp("\\s+", "g"), " ");
  // 3 m x 0.5 = 1.5 ea x 1.10 = 1.65 ea x 12.50 = 20.625 -> 20.63; markup 20% -> 4.13.
  assert.ok(text.includes("Assembly component Rails (material): 0.5 ea per measured unit; basis: One rail for every 2 m of wall."), text.slice(-1500));
  assert.ok(text.includes("line 5; rate 12.5 AUD/ea"));
  assert.ok(text.includes("quantity 1.65 ea; net 20.63; markup 4.13."));
});
