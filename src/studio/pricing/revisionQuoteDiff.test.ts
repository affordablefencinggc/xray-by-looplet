import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  addPricedLine,
  appendPriceBookRevision,
  emptyPriceBookLibrary,
  removePricedLine,
  type PriceBookLibrary,
} from "./priceBooks.ts";
import { issueQuote } from "./quotePdf.ts";
import { verifyIssuedQuote } from "./quoteSeal.ts";
import { applyAssemblyToLibrary, BUILTIN_ASSEMBLIES, evaluateAssembly } from "./quoteTemplates.ts";
import { addTypedPricedLine } from "./typedRate.ts";
import {
  buildReconciledRevisionDiff,
  findMatching3dPartId,
  findQuotedLinesFor3dPart,
  formatClientVariationSummary,
} from "./revisionQuoteDiff.ts";

const DETAILS = {
  from: "Affordable Construction Pty Ltd",
  customer: "Pilot Client",
  siteAddress: "12 Coastal Way, Gold Coast QLD",
  reference: "Q-2026-REV",
  validDays: 30,
  notes: "Pilot revised quote verification",
};

const SEAL_INPUT = {
  approvedBy: "Daniel Sivyer",
  basis: "Verified drawing set Rev A",
  exclusions: ["Latent ground rock excavation"],
  revisionLabel: "Rev A",
  targetCurrency: null,
  includeLineSources: false,
};

function seedBook(
  jobId: string,
  rows: Array<{ stockCode: string; description: string; unit: string; rate: number }>,
): { library: PriceBookLibrary; bookId: string } {
  const lib0 = emptyPriceBookLibrary(jobId);
  const lib1 = appendPriceBookRevision(
    lib0,
    {
      metadata: {
        supplier: "Trade Supply Co",
        currency: "AUD",
        amountDecimals: 2,
        taxBasis: "exclusive",
        taxPercent: 10,
        effectiveDate: "2026-12-01",
        sourceReference: "Pilot CSV 2026",
      },
      source: {
        fileName: "pilot-rates.csv",
        sha256: "a".repeat(64),
        sizeBytes: 512,
        delimiter: ",",
        headers: ["Code", "Description", "Unit", "Rate"],
        mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 },
      },
      rows: rows.map((r, i) => ({
        sourceLine: i + 2,
        stockCode: r.stockCode,
        description: r.description,
        unit: r.unit,
        rate: r.rate,
      })),
    },
    "Pilot Trade Price Book",
    null,
  );
  return { library: lib1, bookId: lib1.books[0]!.id };
}

describe("Revision A -> B reconciled quote diff across all 4 pilot trades (Market Leadership Plan p. 3)", () => {
  it("IND-39 Residential Builder: remove 1 opening + add 28.5 m2 timber deck keeps Rev A sealed & reconciles to the cent", () => {
    const { library: b0, bookId } = seedBook("job-ind39", [
      { stockCode: "WALL-EXT", description: "External brick veneer walls", unit: "m2", rate: 220 },
      { stockCode: "WIN-AWN", description: "Awning aluminium window 1800x1200", unit: "each", rate: 1150 },
      { stockCode: "DECK-HW", description: "Hardwood timber deck 90x19 spotted gum", unit: "m2", rate: 340 },
    ]);
    let lib = addPricedLine(b0, bookId, 1, 2, "113.38"); // walls: 24,943.60
    lib = addPricedLine(lib, bookId, 1, 3, "8"); // 8 windows: 9,200.00
    const sealed = issueQuote(lib, { ...DETAILS, reference: "Q-IND39" }, null, new Date("2026-12-10T00:00:00Z"), undefined, SEAL_INPUT);
    const revA = sealed.issuedQuotes![0]!;
    assert.equal(verifyIssuedQuote(revA).ok, true);

    // Rev B: remove 1 window opening (8 -> 7) + add 28.5 m2 deck (9,690.00)
    const winLineId = sealed.worksheet[1]!.id;
    let revBLib = removePricedLine(sealed, winLineId);
    revBLib = addPricedLine(revBLib, bookId, 1, 3, "7"); // 7 windows: 8,050.00 (-1,150.00)
    revBLib = addPricedLine(revBLib, bookId, 1, 4, "28.5"); // deck: +9,690.00

    const diff = buildReconciledRevisionDiff(revBLib, revA);
    assert.equal(diff.blocked, false);
    if (!diff.blocked) {
      assert.equal(diff.sealedIntegrityOk, true);
      assert.equal(diff.reconciledExact, true);
      assert.equal(diff.revASubtotal, 34143.6);
      assert.equal(diff.revBSubtotal, 42683.6);
      assert.equal(diff.netDelta, 8540);
      assert.equal(diff.additions.total, 9690);
      assert.equal(diff.adjustments.netTotal, -1150);
      assert.equal(diff.unchangedCount, 1);
      const text = formatClientVariationSummary(diff);
      assert.match(text, /EXACT TO THE CENT/);
      assert.match(text, /Hardwood timber deck/);
    }
    // Sealed Rev A remains 100% immutable after Rev B edits
    assert.equal(verifyIssuedQuote(revBLib.issuedQuotes![0]!).ok, true);
  });

  it("IND-38 Quantity Surveyor: drawings + model lines reconcile cleanly without double counting", () => {
    const { library: b0, bookId } = seedBook("job-ind38", [
      { stockCode: "SLAB-150", description: "Concrete floor slab 150 mm (Model)", unit: "m2", rate: 165 },
      { stockCode: "SITE-EXC", description: "Site cut and fill allowance (Drawing)", unit: "m3", rate: 95 },
    ]);
    let lib = addPricedLine(b0, bookId, 1, 2, "122.00"); // 20,130.00
    lib = addPricedLine(lib, bookId, 1, 3, "40.00"); // 3,800.00
    const sealed = issueQuote(lib, { ...DETAILS, reference: "Q-IND38" }, null, new Date("2026-12-10T00:00:00Z"), undefined, SEAL_INPUT);
    const revA = sealed.issuedQuotes![0]!;

    // Rev B: updated site cut volume from revised civil sheet (40 -> 52 m3 = +1,140.00), model slab untouched
    const cutLineId = sealed.worksheet[1]!.id;
    let revBLib = removePricedLine(sealed, cutLineId);
    revBLib = addPricedLine(revBLib, bookId, 1, 3, "52.00");

    const diff = buildReconciledRevisionDiff(revBLib, revA);
    assert.equal(diff.blocked, false);
    if (!diff.blocked) {
      assert.equal(diff.reconciledExact, true);
      assert.equal(diff.unchangedCount, 1);
      assert.equal(diff.netDelta, 1140);
      assert.equal(diff.revASubtotal, 23930);
      assert.equal(diff.revBSubtotal, 25070);
    }
  });

  it("IND-29 Roofing: distinguishes 60.8 m roof-edge gutter basis from 56.0 m wall-line plus valley and penetration", () => {
    const { library: b0, bookId } = seedBook("job-ind29", [
      { stockCode: "ROOF-GUT", description: "Colorbond quad gutter (roof-edge basis)", unit: "m", rate: 42 },
      { stockCode: "ROOF-VAL", description: "Valley flashing & birdproofing", unit: "m", rate: 68 },
      { stockCode: "ROOF-PEN", description: "Roof penetration dektite & flashing", unit: "each", rate: 185 },
    ]);
    // Rev A used 56.0 m wall-line perimeter
    const lib = addPricedLine(b0, bookId, 1, 2, "56.00"); // 2,352.00
    const sealed = issueQuote(lib, { ...DETAILS, reference: "Q-IND29" }, null, new Date("2026-12-10T00:00:00Z"), undefined, SEAL_INPUT);
    const revA = sealed.issuedQuotes![0]!;

    // Rev B corrected to 60.8 m roof-edge perimeter (+4.8 m = +201.60) + 9.5 m valley (+646.00) + 2 penetrations (+370.00)
    let revBLib = removePricedLine(sealed, sealed.worksheet[0]!.id);
    revBLib = addPricedLine(revBLib, bookId, 1, 2, "60.80");
    revBLib = addPricedLine(revBLib, bookId, 1, 3, "9.50");
    revBLib = addPricedLine(revBLib, bookId, 1, 4, "2");

    const diff = buildReconciledRevisionDiff(revBLib, revA);
    assert.equal(diff.blocked, false);
    if (!diff.blocked) {
      assert.equal(diff.reconciledExact, true);
      assert.equal(diff.revASubtotal, 2352);
      assert.equal(diff.revBSubtotal, 3569.6);
      assert.equal(diff.netDelta, 1217.6);
      assert.equal(diff.additions.count, 2);
      assert.equal(diff.additions.total, 1016);
      assert.equal(diff.adjustments.netTotal, 201.6);
    }
  });

  it("IND-43 Fencing: 82.12 m Rev A -> 95.53 m Rev B formula assembly shift reconciles every bay/post/rail/sheet/concrete line", async () => {
    const colorbond = BUILTIN_ASSEMBLIES.find((a) => a.id === "colorbond-fence-1800")!;
    const evalA = evaluateAssembly(colorbond, { L: 82.12, H: 1.8, double_gates: 1, single_gates: 0 }, {}, new Date("2026-12-10T00:00:00Z"));
    const libA = await applyAssemblyToLibrary(emptyPriceBookLibrary("job-ind43"), evalA);
    const sealed = issueQuote(libA, { ...DETAILS, reference: "Q-IND43" }, null, new Date("2026-12-10T00:00:00Z"), undefined, SEAL_INPUT);
    const revA = sealed.issuedQuotes![0]!;

    // Rev B: move gate beside shared corner & extend run to 95.53 m
    const evalB = evaluateAssembly(colorbond, { L: 95.53, H: 1.8, double_gates: 1, single_gates: 0 }, {}, new Date("2026-12-10T00:00:00Z"));
    const libB = await applyAssemblyToLibrary(sealed, evalB);

    const diff = buildReconciledRevisionDiff(libB, revA);
    assert.equal(diff.blocked, false);
    if (!diff.blocked) {
      assert.equal(diff.sealedIntegrityOk, true);
      assert.equal(diff.reconciledExact, true);
      assert.equal(diff.revASubtotal, 10911.36);
      assert.ok(diff.revBSubtotal > diff.revASubtotal);
      assert.equal(Number((diff.revBSubtotal - diff.revASubtotal).toFixed(2)), diff.netDelta);
    }
  });

  it("provides bidirectional 3D part <-> quoted line traceability", async () => {
    let lib = emptyPriceBookLibrary("job-trace");
    lib = (await addTypedPricedLine(lib, {
      description: "External brick veneer walls",
      unit: "m2",
      quantity: "113.38",
      rate: "220.00",
      currency: "AUD",
      taxBasis: "exclusive",
    })).library;
    lib = (await addTypedPricedLine(lib, {
      description: "Colorbond standing-seam metal roof",
      unit: "m2",
      quantity: "145.35",
      rate: "135.00",
      currency: "AUD",
      taxBasis: "exclusive",
    })).library;

    const wallTrace = findQuotedLinesFor3dPart(lib, {
      id: "wall-north-1",
      label: "North external wall",
      category: "wall",
      material: "brick",
    });
    assert.equal(wallTrace.lines.length, 1);
    assert.equal(wallTrace.totalExGst, 24943.6);

    const roofPartId = findMatching3dPartId(
      [
        { id: "wall-north-1", label: "North external wall", category: "wall", material: "brick" },
        { id: "roof-main", label: "Main hip roof", category: "roof", material: "roof" },
      ],
      { description: "Colorbond standing-seam metal roof" },
    );
    assert.equal(roofPartId, "roof-main");
  });
});
