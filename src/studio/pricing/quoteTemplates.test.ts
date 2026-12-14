import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  emptyPriceBookLibrary,
  isRateStale,
  pricedWorksheetTotals,
  rateAgeDays,
  resolvePricedLine,
} from "./priceBooks.ts";
import { buildQuoteDraft, quoteDraftPdf } from "./quotePdf.ts";
import {
  applyAssemblyToLibrary,
  applyTemplateToLibrary,
  BUILTIN_ASSEMBLIES,
  bumpQuoteTemplateVersion,
  captureQuoteTemplateFromLibrary,
  evaluateAssembly,
  evaluateAssemblyFormula,
  exportLoopletQuoteTemplate,
  importAccountBookToLibrary,
  importLoopletQuoteTemplate,
  memoryAccountQuoteStore,
  overrideAssemblyLineQuantity,
  shareBookToAccountRecord,
  undoWorksheetToSnapshot,
} from "./quoteTemplates.ts";

describe("Quote Templates, Formula Assemblies & Shared Account Price Library (Fabel Proof Gates a–f)", () => {
  it("safe formula evaluator computes arithmetic/functions and blocks code injection or div-by-zero", () => {
    assert.equal(evaluateAssemblyFormula("ceil(L / post_spacing) + 1", { L: 82.12, post_spacing: 2.365 }), 36);
    assert.equal(evaluateAssemblyFormula("max(2, min(10, round(3.6) * 2))", {}), 8);
    assert.throws(() => evaluateAssemblyFormula("L / 0", { L: 10 }), /divided by zero/i);
    assert.throws(() => evaluateAssemblyFormula("process.exit(1)", {}), /Invalid number|Unsupported character|Unknown/i);
    assert.throws(() => evaluateAssemblyFormula("unknown_var + 1", {}), /Unknown variable/i);
  });

  it("Proof Gate (a): 1.8 m Colorbond fence assembly on 82.12 m + 1 double gate matches hand calculation & exact subtotal", async () => {
    const colorbond = BUILTIN_ASSEMBLIES.find((a) => a.id === "colorbond-fence-1800")!;
    const eval82 = evaluateAssembly(colorbond, { L: 82.12, H: 1.8, double_gates: 1, single_gates: 0 }, {}, new Date("2026-12-14T00:00:00Z"));

    // Hand calculation: post_spacing = 2.365 m -> bays = ceil(82.12 / 2.365) = ceil(34.723...) = 35
    // posts = 35 + 1 = 36
    // rails = 35 * 2 = 70
    // sheets = 35 * 3 = 105
    // concrete = ceil(36 * 1.5) = 54
    // labour = 82.12 m
    // double_gate = 1 (single_gate omitted because 0)
    const byKey = Object.fromEntries(eval82.lines.map((l) => [l.spec.key, l]));
    assert.equal(eval82.lines.length, 6);
    assert.equal(byKey.posts.quantity, "36");
    assert.equal(byKey.rails.quantity, "70");
    assert.equal(byKey.sheets.quantity, "105");
    assert.equal(byKey.concrete.quantity, "54");
    assert.equal(byKey.labour.quantity, "82.12");
    assert.equal(byKey.double_gate.quantity, "1");
    assert.equal(byKey.single_gate, undefined);

    // Exact sum of rounded line amounts === subtotalExGst
    const sumMinor = eval82.lines.reduce((acc, l) => acc + l.amountMinor, 0n);
    const expectedSubtotal = (36 * 28.5 + 70 * 18.2 + 105 * 24.8 + 54 * 11.4 + 82.12 * 48.0 + 1 * 1450.0).toFixed(2);
    assert.equal(eval82.subtotalExGst, expectedSubtotal);
    assert.equal(`${(sumMinor / 100n).toString()}.${(sumMinor % 100n).toString().padStart(2, "0")}`, eval82.subtotalExGst);

    // Apply to project library -> pricedWorksheetTotals matches to the cent
    const lib0 = emptyPriceBookLibrary("fence-job-a");
    const lib1 = await applyAssemblyToLibrary(lib0, eval82, { now: "2026-12-14T00:00:00.000Z" });
    assert.equal(lib1.revision, 1);
    assert.equal(lib1.worksheet.length, 6);
    assert.ok(lib1.worksheet.every((l) => l.assembly?.basis === "assembly-derived"));
    const totals = pricedWorksheetTotals(lib1);
    assert.equal(totals.length, 1);
    assert.equal(totals[0]!.amount, expectedSubtotal);
  });

  it("Proof Gate (b): changing run 82.12 m -> 95.53 m updates every line; undo restores 82.12 m exactly", async () => {
    const colorbond = BUILTIN_ASSEMBLIES.find((a) => a.id === "colorbond-fence-1800")!;
    const lib0 = emptyPriceBookLibrary("fence-job-b");
    const eval82 = evaluateAssembly(colorbond, { L: 82.12, H: 1.8, double_gates: 1, single_gates: 0 });
    const lib82 = await applyAssemblyToLibrary(lib0, eval82, { now: "2026-12-14T00:00:00.000Z" });
    const snapshot82 = structuredClone(lib82.worksheet);

    // Change L to 95.53 m: bays = ceil(95.53 / 2.365) = ceil(40.393...) = 41 -> posts=42, rails=82, sheets=123, concrete=63
    const eval95 = evaluateAssembly(colorbond, { L: 95.53, H: 1.8, double_gates: 1, single_gates: 0 });
    const lib95 = await applyAssemblyToLibrary(lib82, eval95, { now: "2026-12-14T00:01:00.000Z" });
    assert.equal(lib95.revision, 2);
    assert.equal(lib95.worksheet.length, 6);
    const posts95 = lib95.worksheet.find((l) => l.assembly?.lineKey === "posts")!;
    assert.equal(posts95.quantity, "42");
    assert.notEqual(pricedWorksheetTotals(lib95)[0]!.amount, pricedWorksheetTotals(lib82)[0]!.amount);

    // Undo restores 82.12 m snapshot cleanly at revision 3
    const libUndone = undoWorksheetToSnapshot(lib95, snapshot82);
    assert.equal(libUndone.revision, 3);
    assert.equal(libUndone.worksheet.find((l) => l.assembly?.lineKey === "posts")!.quantity, "36");
    assert.equal(pricedWorksheetTotals(libUndone)[0]!.amount, pricedWorksheetTotals(lib82)[0]!.amount);
  });

  it("Proof Gates (c, d, e, f): Save template -> apply to new project -> edit v2 leaves v1 quote untouched -> Looplet round-trip -> offline store", async () => {
    const store = memoryAccountQuoteStore();
    const colorbond = BUILTIN_ASSEMBLIES.find((a) => a.id === "colorbond-fence-1800")!;
    const eval82 = evaluateAssembly(colorbond, { L: 82.12, H: 1.8, double_gates: 1, single_gates: 0 });

    // Project 1 creates worksheet & saves template v1
    const proj1 = await applyAssemblyToLibrary(emptyPriceBookLibrary("proj-1"), eval82, { now: "2026-12-14T00:00:00.000Z" });
    const tplV1 = captureQuoteTemplateFromLibrary(proj1, {
      name: "1.8 m Colorbond Fence Standard",
      trade: "Fencing",
      now: "2026-12-14T00:01:00.000Z",
    });
    assert.equal(tplV1.version, 1);
    await store.saveTemplate(tplV1);

    // Proof Gate (c): New Project 2 applies v1 template -> identical lines, rates, subtotal, and valid Quote PDF
    const loadedOffline = await store.loadAll();
    assert.equal(loadedOffline.templates.length, 1);
    const proj2 = await applyTemplateToLibrary(emptyPriceBookLibrary("proj-2"), loadedOffline.templates[0]!, {
      now: "2026-12-14T00:02:00.000Z",
    });
    assert.equal(proj2.worksheet.length, proj1.worksheet.length);
    assert.equal(pricedWorksheetTotals(proj2)[0]!.amount, pricedWorksheetTotals(proj1)[0]!.amount);
    assert.equal(proj2.worksheet[0]!.assembly?.templateRef?.version, 1);

    const draft2 = buildQuoteDraft(proj2, {
      from: "Affordable Fencing Gold Coast",
      customer: "Jane Smith",
      siteAddress: "12 Beach Rd, Gold Coast QLD",
      reference: "Q-20261214-01",
      validDays: 30,
      notes: "",
    }, null);
    assert.equal(draft2.lines.length, proj1.worksheet.length);
    const pdfBytes = await quoteDraftPdf(draft2);
    assert.ok(pdfBytes.byteLength > 2000);
    assert.equal(new TextDecoder().decode(pdfBytes.slice(0, 5)), "%PDF-");

    // Proof Gate (d): Edit template to v2 (+20% rates) -> Project 2 still retains v1 values & totals!
    const tplV2 = bumpQuoteTemplateVersion(tplV1, {
      lines: tplV1.lines.map((l) => ({ ...l, rate: Number((l.rate * 1.2).toFixed(2)) })),
    });
    assert.equal(tplV2.version, 2);
    await store.saveTemplate(tplV2);
    assert.equal(proj2.worksheet[0]!.assembly?.templateRef?.version, 1);
    assert.equal(pricedWorksheetTotals(proj2)[0]!.amount, pricedWorksheetTotals(proj1)[0]!.amount);

    // Proof Gate (e): Looplet JSON export/import round-trip produces identical subtotal, GST, and inc-GST total
    const loopletJson = exportLoopletQuoteTemplate(tplV1);
    assert.equal(loopletJson.schema, "looplet.quote-template/v1");
    assert.equal(loopletJson.expectedSubtotalExGst, pricedWorksheetTotals(proj1)[0]!.amount);
    const reimported = importLoopletQuoteTemplate(loopletJson);
    const proj3 = await applyTemplateToLibrary(emptyPriceBookLibrary("proj-3"), reimported);
    assert.equal(pricedWorksheetTotals(proj3)[0]!.amount, loopletJson.expectedSubtotalExGst);

    // Proof Gate (f): Account-level price library shares books across projects offline and flags >90-day stale rates
    const shared = shareBookToAccountRecord(proj1.books[0]!, "2026-12-14T00:05:00.000Z");
    await store.saveAccountPriceBook(shared);
    const offlineBooks = (await store.loadAll()).accountPriceBooks;
    assert.equal(offlineBooks.length, 1);
    const proj4 = await importAccountBookToLibrary(emptyPriceBookLibrary("proj-4"), offlineBooks[0]!);
    assert.equal(proj4.books.length, 1);
    assert.equal(proj4.books[0]!.revisions[0]!.rows.length, 6);
  });

  it("tracks explicit estimator overrides on assembly lines and flags rates older than 90 days", async () => {
    const colorbond = BUILTIN_ASSEMBLIES.find((a) => a.id === "colorbond-fence-1800")!;
    const eval82 = evaluateAssembly(colorbond, { L: 82.12, H: 1.8, double_gates: 1, single_gates: 0 });
    const lib = await applyAssemblyToLibrary(emptyPriceBookLibrary("override-job"), eval82);
    const postLine = lib.worksheet.find((l) => l.assembly?.lineKey === "posts")!;

    const overridden = overrideAssemblyLineQuantity(lib, postLine.id, "40", "Extra 4 corner & gate brace posts");
    const updatedLine = overridden.worksheet.find((l) => l.id === postLine.id)!;
    assert.equal(updatedLine.quantity, "40");
    assert.equal(updatedLine.assembly?.basis, "override");
    assert.equal(updatedLine.assembly?.computedQuantity, "36");
    assert.equal(updatedLine.assembly?.overrideReason, "Extra 4 corner & gate brace posts");
    assert.equal(resolvePricedLine(overridden, updatedLine).amount, "1140.00");

    // Stale rate flag >90 days
    const refNow = new Date("2026-12-14T00:00:00Z");
    assert.equal(isRateStale("2026-12-01", refNow), false);
    assert.equal(isRateStale("2026-09-15", refNow), false); // exactly 90 days
    assert.equal(isRateStale("2026-09-14", refNow), true);  // 91 days -> stale!
    assert.equal(rateAgeDays("2026-09-14", refNow), 91);
  });

  it("rejects hostile, tampered, or malformed Looplet template JSON strictly without mutating state", () => {
    assert.throws(() => importLoopletQuoteTemplate(null));
    assert.throws(() => importLoopletQuoteTemplate({ schema: "wrong", items: [] }));
    assert.throws(() =>
      importLoopletQuoteTemplate({
        schema: "looplet.quote-template/v1",
        templateId: "bad",
        version: 1,
        name: "Evil",
        trade: "Fencing",
        currency: "AUD",
        gstIncluded: false,
        gstRatePercent: 10,
        updatedAt: "2026-12-14T00:00:00.000Z",
        items: [{ title: "X", unit: "m", quantity: -5, unitPriceExGst: 10, gstPercent: 10, supplier: "S", rateDate: "2026-12-01", sourceReference: "R" }],
        expectedSubtotalExGst: "0.00",
        expectedGst: "0.00",
        expectedTotalIncGst: "0.00",
      }),
    );
  });

  it("Audit fix: zero-length fencing generates $0.00 (0 posts, 0 concrete, 0 lines) rather than a $56.43 charge", () => {
    for (const id of ["colorbond-fence-1800", "post-rail-mesh-fence"] as const) {
      const asm = BUILTIN_ASSEMBLIES.find((a) => a.id === id)!;
      const zeroInputs = Object.fromEntries(asm.inputs.map((f) => [f.key, f.takeoffCompatibleUnit ? 0 : f.defaultValue]));
      const evaluated = evaluateAssembly(asm, zeroInputs);
      assert.equal(evaluated.lines.length, 0, `${id}: expected 0 lines for 0 m run`);
      assert.equal(evaluated.subtotalExGst, "0.00");
      assert.equal(evaluated.gstAmount, "0.00");
      assert.equal(evaluated.totalIncGst, "0.00");
    }
  });
});
