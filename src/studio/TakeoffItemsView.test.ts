import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { TakeoffItemsView as TakeoffItemsViewType, TakeoffItemsViewProps } from "./TakeoffItemsView.tsx";
import type { TakeoffTotals, TakeoffMeasurement, TakeoffOverlapPair } from "./takeoffItems.ts";
import type { TakeoffItem, TakeoffOverlapDecision } from "./domain.ts";
import type { TakeoffSourceTarget } from "./takeoffSourceLink.ts";
import type { PublishedSourceModel, SourceModelPartOption } from "./SourceModelPartsContext.tsx";
import type { ModelPartAssociationDisplay } from "./TakeoffItemsView.tsx";
import type { CalibrationLineage } from "./calibrationRevision.ts";
import { groupBreakdown } from "./takeoffTrades.ts";
import { itemAreaBases } from "./takeoffAreaBasis.ts";

const here = dirname(fileURLToPath(import.meta.url));
const cacheRoot = resolve("node_modules/.cache");
mkdirSync(cacheRoot, { recursive: true });
const dir = mkdtempSync(join(cacheRoot, "takeoff-items-view-test-"));
const source = readFileSync(join(here, "TakeoffItemsView.tsx"), "utf8");
const overlapSource = readFileSync(join(here, "takeoffOverlapReview.ts"), "utf8");
writeFileSync(
  join(dir, "takeoffOverlapReview.cjs"),
  ts.transpileModule(overlapSource, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
    fileName: "takeoffOverlapReview.ts",
  }).outputText,
);
writeFileSync(
  join(dir, "scrollCue.cjs"),
  ts.transpileModule(readFileSync(join(here, "scrollCue.ts"), "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
    fileName: "scrollCue.ts",
  }).outputText,
);
const scrollSource = readFileSync(join(here, "ScrollableTable.tsx"), "utf8");
writeFileSync(
  join(dir, "ScrollableTable.cjs"),
  ts.transpileModule(scrollSource, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    fileName: "ScrollableTable.tsx",
  }).outputText.replaceAll("./scrollCue.ts", "./scrollCue.cjs"),
);
// U-11: the view reads the unit choice from units.ts, compiled beside it.
writeFileSync(join(dir, "units.cjs"), ts.transpileModule(readFileSync(join(here, "units.ts"), "utf8"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  fileName: "units.ts",
}).outputText);
const compiledView = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  fileName: "TakeoffItemsView.tsx",
}).outputText.replaceAll("./takeoffOverlapReview.ts", "./takeoffOverlapReview.cjs").replaceAll("./ScrollableTable.tsx", "./ScrollableTable.cjs").replaceAll("./units.ts", "./units.cjs");
writeFileSync(
  join(dir, "TakeoffItemsView.cjs"),
  compiledView,
);

const require = createRequire(import.meta.url);
let View: typeof TakeoffItemsViewType;
before(() => { View = require(join(dir, "TakeoffItemsView.cjs")).TakeoffItemsView; });
after(() => rmSync(dir, { recursive: true, force: true }));

const fence: TakeoffItem = { id: "i-fence", name: "Boundary fence", kind: "length", wastePercent: 10, note: "" };
const slab: TakeoffItem = { id: "i-slab", name: "Slab", kind: "area", wastePercent: 0, note: "" };

const measurement = (over: Partial<TakeoffMeasurement>): TakeoffMeasurement => ({
  entityType: "run", entityId: "r1", label: "Run 01", sheet: 0, kind: "length", unit: "m",
  quantity: 5, quantityOrigin: "unrecorded", reason: null, itemId: null, ...over,
});

function totalsFor(items: TakeoffItem[], measurements: TakeoffMeasurement[]): TakeoffTotals {
  return {
    items: items.map((item) => {
      const members = measurements.filter((m) => m.itemId === item.id);
      const quantity = members.reduce((sum, m) => sum + (m.quantity ?? 0), 0);
      return {
        item, unit: item.kind === "length" ? "m" : item.kind === "area" ? "m²" : "ea",
        quantity, orderQuantity: quantity * (1 + item.wastePercent / 100),
        bySheet: [...new Set(members.filter((m) => m.quantity !== null).map((m) => m.sheet))].sort().map((sheet) => ({
          sheet,
          quantity: members.filter((m) => m.sheet === sheet && m.quantity !== null).reduce((s, m) => s + m.quantity!, 0),
          measurements: members.filter((m) => m.sheet === sheet && m.quantity !== null).length,
        })),
        measurements: members.length, uncounted: members.filter((m) => m.quantity === null).length,
        overlapHeld: 0, overlapHeldQuantity: 0, overlapExcluded: 0, overlapExcludedQuantity: 0,
        countedMeasurements: members.filter((m) => m.quantity !== null).length,
      };
    }),
    unassigned: measurements.filter((m) => !m.itemId),
    uncounted: measurements.filter((m) => m.itemId && m.quantity === null),
    overlapPairs: [], overlapIssues: [],
  };
}

function render(over: Partial<TakeoffItemsViewProps> = {}, items: TakeoffItem[] = [fence, slab], measurements: TakeoffMeasurement[] = []) {
  const props: TakeoffItemsViewProps = {
    items, measurements, totals: totalsFor(items, measurements), calibrationLineages: new Map(), sourceLinks: new Map(), modelParts: [], sourceModel: null,
    modelPartAssociations: new Map(), sourceNavigationStatus: "", drawingName: "house.dxf", error: null,
    onAdd: () => {}, onUpdate: () => {}, onRemove: () => {}, onAssign: () => {}, onOpenSource: () => {}, onExport: () => {}, onExportXlsx: () => {}, onExportEvidence: () => {}, onExportEvidenceXlsx: () => {}, onDismissError: () => {},
    onReviewOverlap: (_pairId: string, _decision: TakeoffOverlapDecision | null) => {},
    onAssociateModelPart: () => {}, onRemoveModelPartAssociation: () => {}, onOpenModel: () => {},
    ...over,
  };
  return renderToStaticMarkup(React.createElement(View, props));
}

describe("TakeoffItemsView", () => {
  it("labels the historical run as superseded and excluded from the measured total", () => {
    const html = render({}, [fence], [measurement({
      itemId: fence.id, quantity: null, reason: "Earlier issue",
      historicalRun: { grossLengthM: 5, gateDeductionM: 1, netLengthM: 4 },
    })]);
    assert.ok(html.includes("Historical 4.00 m · superseded · not counted"));
    assert.match(html, /Assigned but not counted/);
  });

  it("shows source-linked actions and held totals for an unresolved overlap", () => {
    const pair: TakeoffOverlapPair = {
      id: "f".repeat(64), projectId: "project-a", documentId: "doc-a", sourceSha256: "a".repeat(64),
      sheet: 0, itemId: fence.id,
      left: { entityType: "run", entityId: "r1", label: "North wall", quantity: 5, geometryFingerprint: "b".repeat(64) },
      right: { entityType: "sketch", entityId: "s1", label: "Wall trace", quantity: 4, geometryFingerprint: "c".repeat(64) },
      decision: null,
    };
    const totals = totalsFor([fence], [
      measurement({ entityType: "run", entityId: "r1", label: "North wall", itemId: fence.id }),
      measurement({ entityType: "sketch", entityId: "s1", label: "Wall trace", itemId: fence.id, quantity: 4 }),
    ]);
    totals.items[0] = { ...totals.items[0]!, quantity: 0, orderQuantity: 0, bySheet: [], overlapHeld: 2, overlapHeldQuantity: 9, countedMeasurements: 0 };
    totals.overlapPairs = [pair];
    const target = (entityType: "run" | "sketch", entityId: string): TakeoffSourceTarget => ({
      projectId: "project-a", documentId: "doc-a", sourceSha256: "a".repeat(64), sheet: 0,
      entityType, entityId, region: { x: 1, y: 2, width: 3, height: 4 },
    });
    const calls: Array<[string, TakeoffOverlapDecision | null]> = [];
    const html = render({
      totals,
      sourceLinks: new Map([["run:r1", target("run", "r1")], ["sketch:s1", target("sketch", "s1")]]),
      onReviewOverlap: (id, decision) => calls.push([id, decision]),
    }, [fence], [
      measurement({ entityType: "run", entityId: "r1", label: "North wall", itemId: fence.id }),
      measurement({ entityType: "sketch", entityId: "s1", label: "Wall trace", itemId: fence.id, quantity: 4 }),
    ]);
    assert.match(html, /Overlap and duplicate review/);
    assert.match(html, /Open North wall source region/);
    assert.match(html, /Open Wall trace source region/);
    assert.match(html, /Both are distinct · include both/);
    assert.match(html, /Exclude North wall as duplicate/);
    assert.match(html, /held pending overlap review/);
    assert.match(html, /Withheld/);
    assert.equal(calls.length, 0, "server rendering does not fire operator choices");
  });

  it("tells a new user what to do first", () => {
    const html = render({}, [], []);
    assert.match(html, /No items yet\. Add one/);
    assert.match(html, /Nothing measured yet/);
    assert.match(html, /Totals are for house\.dxf/);
  });

  it("shows each item with its sheet breakdown, total and quantity with waste", () => {
    const measurements = [
      measurement({ entityId: "r1", sheet: 0, quantity: 5, itemId: "i-fence" }),
      measurement({ entityId: "r2", label: "Run 02", sheet: 0, quantity: 10, itemId: "i-fence" }),
      measurement({ entityId: "r3", label: "Run 03", sheet: 1, quantity: 10, itemId: "i-fence" }),
    ];
    const html = render({}, [fence, slab], measurements);
    assert.match(html, /Sheet 1: 15\.00 m/);
    assert.match(html, /Sheet 2: 10\.00 m/);
    assert.match(html, /<strong>25\.00<\/strong> m/);
    assert.match(html, /<strong>27\.50<\/strong> m/, "10% allowance on 25 m");
    assert.match(html, /Length \(m\) · 3 measurements/);
  });

  it("U-11: with imperial chosen, the same item shows feet and inches and square feet; the stored figures are untouched", () => {
    const units = require(join(dir, "units.cjs"));
    const measurements = [
      measurement({ entityId: "r1", sheet: 0, quantity: 5, itemId: "i-fence" }),
      measurement({ entityId: "r2", label: "Run 02", sheet: 0, quantity: 10, itemId: "i-fence" }),
      measurement({ entityId: "r3", label: "Run 03", sheet: 1, quantity: 10, itemId: "i-fence" }),
    ];
    let html = "";
    try { units.chooseUnitSystem("imperial"); html = render({}, [fence, slab], measurements); }
    finally { units.chooseUnitSystem("metric"); }
    const q = (text: string) => text.replaceAll("'", "&#x27;").replaceAll('"', "&quot;");
    // 15 m = 590.551 in = 49 ft 2.551 in, x16 = 40.8 -> 41/16 = 2 9/16 in.
    assert.ok(html.includes(`Sheet 1: ${q(`49' 2 9/16"`)}`), html);
    // 10 m = 393.701 in = 32 ft 9.701 in, x16 = 155.2 -> 155/16 = 9 11/16 in.
    assert.ok(html.includes(`Sheet 2: ${q(`32' 9 11/16"`)}`));
    // 25 m = 984.252 in = 82 ft 0.252 in, x16 = 4.03 -> 4/16 = 1/4 in.
    assert.ok(html.includes(`<strong>${q(`82' 1/4"`)}</strong>`));
    // 27.5 m (10% on 25 m) = 1082.677 in = 90 ft 2.677 in, x16 = 42.8 -> 43/16 = 2 11/16 in.
    assert.ok(html.includes(`<strong>${q(`90' 2 11/16"`)}</strong>`));
    assert.ok(html.includes("<strong>0.00 sq ft</strong>"));
    assert.match(html, /Length \(ft-in\) · 3 measurements/);
    assert.match(html, /Area \(sq ft\) · 0 measurements/);
    assert.ok(html.includes(`<td class="takeoff-number">${q(`16' 4 7/8"`)}</td>`), "5 m = 196.85 in = 16 ft 4.85 in, x16 = 77.6 -> 78/16 = 4 7/8 in");
    assert.equal(measurements[0].quantity, 5, "the measurement itself stays in metres");
  });

  it("U-11: a pack size typed in the shown units is stored in metric", () => {
    const { readPackSize } = require(join(dir, "TakeoffItemsView.cjs"));
    const near = (got: { ok: boolean; value?: number | null }, want: number) => { assert.ok(got.ok); assert.ok(Math.abs((got.value as number) - want) < 1e-12, String(got.value)); };
    near(readPackSize("20'", "length", "imperial"), 6.096);
    near(readPackSize("20", "length", "imperial"), 6.096);
    near(readPackSize("100", "area", "imperial"), 9.290304);
    near(readPackSize("6", "length", "metric"), 6);
    near(readPackSize("12", "count", "imperial"), 12);
    assert.deepEqual(readPackSize("", "length", "imperial"), { ok: true, value: null });
    assert.equal(readPackSize("abc", "length", "imperial").ok, false);
  });

  it("shows the creation origin of each quantity and keeps missing legacy origins explicit", () => {
    const rows = [
      measurement({ entityId: "manual", label: "Manual trace", quantityOrigin: "manual" }),
      measurement({ entityId: "assistant", label: "Assistant trace", quantityOrigin: "assistant" }),
      measurement({ entityId: "model", label: "Model quantity", quantityOrigin: "model" }),
      measurement({ entityId: "mixed", label: "Merged trace", quantityOrigin: "mixed" }),
      measurement({ entityId: "legacy", label: "Older trace", quantityOrigin: undefined }),
    ];
    const html = render({}, [fence], rows);
    for (const label of ["Manual", "AI assistant", "Model-linked", "Mixed origins", "Origin not recorded"])
      assert.match(html, new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.match(html, /Origin records how the quantity geometry was created/);
    assert.match(html, /A model-part link is a separate operator reference and never changes the measured quantity/);
    assert.match(html, /Older record; origin was not saved\. None is assumed\./);
    assert.match(html, /<th>Measurement<\/th><th>Sheet<\/th><th>Calibration<\/th><th>Quantity<\/th><th>Item<\/th><th>Source<\/th><th>Model parts<\/th>/);
    assert.match(html, /<div class="takeoff-measurements-table-scroll" role="region" aria-label="Measurements table" tabindex="0"><table class="takeoff-items-table takeoff-measurements-table">/);
  });

  it("keeps the measurement columns in place when measurements can be chosen for a bulk assign", () => {
    const html = render({
      onBulkAssign: () => true,
      previewBulkAssign: () => ({ rows: [], itemTotals: [], changed: 0, problems: [] }),
    }, [fence], [measurement({ entityId: "r1", label: "Run 01" })]);
    assert.match(html, /<thead><tr><th>Measurement<\/th><th>Sheet<\/th><th>Calibration<\/th>/, "no extra first column, so the fixed column widths stay on their columns");
    assert.match(html, /<tbody><tr><td><input type="checkbox" class="takeoff-choose" aria-label="Choose Run 01"/, "the choose box sits in the Measurement cell");
  });

  it("offers only exact-source model parts and labels the operator link separately from quantity origin", () => {
    const part: SourceModelPartOption = { id: "wall-ground-01", label: "Ground wall 01", type: "wall", page: 1 };
    const model: PublishedSourceModel = {
      projectId: "project-1", documentId: "doc-1", sourceSha256: "a".repeat(64),
      fingerprint: "b".repeat(64), kind: "plan-trace", revision: "page-1", parts: [part],
    };
    const link: ModelPartAssociationDisplay = {
      id: "link-1", modelPartId: part.id, modelPartLabel: part.label, modelPartType: part.type,
      modelKind: "plan-trace", state: "current",
    };
    const html = render({ sourceModel: model, modelParts: [part], modelPartAssociations: new Map([["run:r1", [link]]]) }, [fence], [
      measurement({ entityId: "r1", label: "North wall", quantityOrigin: "manual" }),
    ]);
    assert.match(html, /Ground wall 01/);
    assert.match(html, /operator-linked · current model/);
    assert.match(html, /Parts from the automatic trace model for this exact drawing/);
    assert.match(html, /<option value="wall-ground-01">Ground wall 01 · wall · wall-ground-01<\/option>/);
    assert.match(html, /Origin records how the quantity geometry was created/);
    assert.match(html, /<span class="takeoff-origin-badge takeoff-origin-manual"[^>]*>Manual<\/span>/);
  });

  it("asks the user to open Model before linking when the matching model is unavailable", () => {
    const html = render({}, [fence], [measurement({ entityId: "r1" })]);
    assert.match(html, /Generate this drawing&#x27;s source-linked model before selecting a part/);
    assert.match(html, />Open Model<\/button>/);
    assert.doesNotMatch(html, /Choose a model part/);
  });

  it("keeps a saved model link visibly stale when its exact source is no longer active", () => {
    const stale: ModelPartAssociationDisplay = {
      id: "link-stale", modelPartId: "wall-old", modelPartLabel: "Old wall", modelPartType: "wall",
      modelKind: "plan-trace", state: "source-stale",
    };
    const html = render({ modelPartAssociations: new Map([["run:r1", [stale]]]) }, [fence], [measurement({ entityId: "r1" })]);
    assert.match(html, /saved link · different drawing revision/);
    assert.match(html, /Old wall/);
  });

  it("does not call a saved model link current when source identity cannot be verified", () => {
    const unverified: ModelPartAssociationDisplay = {
      id: "link-unverified", modelPartId: "wall-a", modelPartLabel: "Wall A", modelPartType: "wall",
      modelKind: "plan-trace", state: "source-unverified",
    };
    const html = render({ modelPartAssociations: new Map([["run:r1", [unverified]]]) }, [fence], [measurement({ entityId: "r1" })]);
    assert.match(html, /saved link · source not verified/);
    assert.match(html, /Wall A/);
    assert.doesNotMatch(html, /operator-linked · current model/);
  });

  it("shows exact registered drawing and calibration lineage beside each sheet measurement", () => {
    const lineage: CalibrationLineage = {
      status: "current", sourceName: "Synthetic-plan.pdf", documentId: "doc-a", sourceSha256: "a".repeat(64),
      drawingTitle: "Synthetic floor plan", drawingNumber: "A-01", revisionLabel: "B", issue: null,
      sheet: 0, state: "locked", calibrationSource: "declared", candidateMethod: "two-point",
      candidateDocumentId: "doc-a", candidateSourceSha256: "a".repeat(64), candidateMatchesActiveSource: true,
      measurementIssue: null,
    };
    const html = render({ calibrationLineages: new Map([[0, lineage]]) }, [fence], [measurement({ entityId: "r1" })]);
    assert.match(html, /Locked · current issue/);
    assert.match(html, /Synthetic floor plan/);
    assert.match(html, /Drawing A-01 · Rev B/);
    assert.match(html, /SHA-256 · a{12}…/);
  });

  it("offers a measurement only the items that can take it", () => {
    const html = render({}, [fence, slab], [measurement({ entityId: "r1" })]);
    const select = /<select aria-label="Item for Run 01"[\s\S]*?<\/select>/.exec(html)![0];
    assert.match(select, /Boundary fence/);
    assert.doesNotMatch(select, /Slab/, "an area item cannot take a length");
    assert.match(select, /Not assigned/);
  });

  it("marks the selected item and says what is still unassigned", () => {
    const html = render({}, [fence], [
      measurement({ entityId: "r1", itemId: "i-fence" }),
      measurement({ entityId: "r2", label: "Run 02" }),
    ]);
    assert.match(html, /<option value="i-fence" selected="">Boundary fence<\/option>/);
    assert.match(html, /1 measurement is not assigned to an item yet/);
  });

  it("shows an uncountable measurement with its reason rather than a number", () => {
    const html = render({}, [slab], [
      measurement({ entityType: "area", entityId: "a1", label: "Slab A", kind: "area", unit: "m²", quantity: null,
        reason: "Explicitly classify this source area as a room area or roof plane.", itemId: "i-slab" }),
    ]);
    assert.match(html, /not counted/);
    assert.match(html, /Assigned but not counted/);
    assert.match(html, /Slab A: Explicitly classify this source area/);
    assert.match(html, /1 not counted yet/);
  });

  it("shows a refused edit as an alert with its reason", () => {
    const html = render({ error: 'There is already an item called "Slab".' });
    assert.match(html, /role="alert"/);
    assert.match(html, /There is already an item called &quot;Slab&quot;\./);
  });

  it("offers a page-and-region source link only for verified measurement sources", () => {
    const target: TakeoffSourceTarget = {
      projectId: "project-a", documentId: "drawing-a", sourceSha256: "a".repeat(64),
      sheet: 2, entityType: "run", entityId: "run-a", region: { x: 10, y: 20, width: 30, height: 4 },
    };
    const html = render({
      sourceLinks: new Map([[`run:run-a`, target]]),
      sourceNavigationStatus: "Showing page 3 · current source revision verified.",
    }, [fence], [measurement({ entityId: "run-a", label: "Boundary west" })]);
    assert.match(html, /Open source page 3 region for Boundary west/);
    assert.match(html, /Page 3 · current verified revision/);
    assert.match(html, /Showing page 3 · current source revision verified/);
    assert.doesNotMatch(html, /synthetic\.svg|aaaa/);
  });

  it("marks a source as unavailable instead of offering a stale navigation action", () => {
    const html = render({}, [fence], [measurement({ entityId: "run-a", label: "Boundary west" })]);
    assert.match(html, /Source revision unavailable/);
    assert.doesNotMatch(html, /Open source page/);
  });

  it("counts are whole numbers and the add button needs a name", () => {
    const posts: TakeoffItem = { id: "i-posts", name: "Posts", kind: "count", wastePercent: 0, note: "" };
    const html = render({}, [posts], [
      measurement({ entityType: "gate", entityId: "g1", label: "Gate 1", kind: "count", unit: "ea", quantity: 1, itemId: "i-posts" }),
    ]);
    assert.match(html, /<strong>1<\/strong> ea/);
    assert.match(html, /<button type="submit" class="pill-dark" disabled="">Add item<\/button>/);
  });

  it("keeps the summary download and adds a separate evidence export", () => {
    const html = render({}, [fence], [measurement({ entityId: "r1", itemId: "i-fence" })]);
    assert.match(html, /Download summary CSV/);
    assert.match(html, /Download summary XLSX/);
    assert.match(html, /Download evidence CSV/);
    assert.match(html, /Download evidence XLSX/);
    assert.match(html, /only verified source regions\. A related part ID appears only for an operator link to the exact current source model; it never supplies the quantity/);
  });

  it("escapes item names rather than injecting them", () => {
    const evil: TakeoffItem = { id: "i-x", name: '<img src=x onerror=alert(1)>', kind: "length", wastePercent: 0, note: "" };
    const html = render({}, [evil], []);
    assert.doesNotMatch(html, /<img src=x/);
    assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  });
});

describe("T-06: trade and work package", () => {
  const carpentry: TakeoffItem = { ...fence, trade: "Carpentry", workPackage: "WP-1 Boundary" };
  const posts: TakeoffItem = { id: "i-posts", name: "Posts", kind: "count", wastePercent: 0, note: "", trade: "Carpentry" };
  const ms = [measurement({ entityId: "r1", itemId: "i-fence", quantity: 12.5 }), measurement({ entityId: "r2", itemId: "i-fence", quantity: 2.5 }),
    measurement({ entityType: "gate", entityId: "g1", label: "Gate 1", kind: "count", unit: "ea", quantity: 1, itemId: "i-posts" }),
    measurement({ entityId: "r3", label: "Run 03", quantity: 4 })];
  const props = (items: TakeoffItem[]): Partial<TakeoffItemsViewProps> => {
    const totals = totalsFor(items, ms);
    return { totals, groupBreakdowns: { trade: groupBreakdown(totals, "trade"), workPackage: groupBreakdown(totals, "workPackage") },
      groupNames: { trade: ["Carpentry"], workPackage: ["WP-1 Boundary"] }, previewReclassify: () => { throw Error("not in a static render"); }, onReclassify: () => true };
  };
  it("shows each item's trade and work package fields, and the totals by each with the check that they add up", () => {
    const html = render(props([carpentry, posts, slab]), [carpentry, posts, slab], ms);
    assert.match(html, /aria-label="Trade for Boundary fence"[^>]*value="Carpentry"/);
    assert.match(html, /aria-label="Work package for Posts"[^>]*value=""/);
    assert.match(html, /<datalist id="takeoff-trade-names"><option value="Carpentry"><\/option><\/datalist>/);
    assert.match(html, /aria-label="Rename trade Carpentry"/);
    assert.match(html, /<td>Boundary fence, Posts<\/td><td class="takeoff-number">3<\/td><td class="takeoff-number" data-group-quantity="true">15\.00 m \+ 1 ea<\/td>/);
    assert.match(html, /No work package<\/span><\/td><td>Posts, Slab<\/td>/);
    assert.match(html, /data-group-check="balanced"[^>]*>Check: the trade rows add up to the item totals \(15\.00 m \+ 0\.00 m² \+ 1 ea\), and each of the 3 counted measurements is in one row only\.</);
    assert.match(html, /1 counted measurement belongs to no item \(4\.00 m\), so to no trade either\./);
  });
  it("shows nothing of it to a caller that does not offer reclassification", () => {
    const html = render({}, [carpentry], ms);
    assert.doesNotMatch(html, /Trade for|Trades and work packages|takeoff-trade-names/);
  });
});

describe("U-09: a refused add keeps what was typed", () => {
  it("clears the form only when the add was accepted, and the panel reports acceptance", () => {
    const view = readFileSync(join(here, "TakeoffItemsView.tsx"), "utf8");
    const panel = readFileSync(join(here, "TakeoffItemsPanel.tsx"), "utf8");
    assert.match(view, /const accepted = props\.onAdd\([^\n]*\);\n\s+if \(accepted === false\) return;\n\s+setName\(""\);/);
    assert.match(panel, /onAdd=\{\(draft\) => addTakeoffItem\(draft\) !== null\}/);
  });
});

// T-05 (2026-10-30): the basis an area's quantity rests on is printed beside it in the measurement list, and the item row says what
// its counted areas rest on; an item that adds plan areas and sloped roof surfaces is flagged.
describe("T-05: the basis beside each counted area", () => {
  const roof: TakeoffItem = { id: "i-roof", name: "Roof", kind: "area", wastePercent: 0, note: "" };
  const areaRow = (id: string, itemId: string | null, basis: "plan" | "sloped-surface" | "not-established", quantity: number | null, projected: number | null, pitch: number | null) =>
    measurement({ entityType: "area", entityId: id, label: id, kind: "area", unit: "m²", quantity, itemId, reason: quantity === null ? "Roof pitch evidence is required" : null,
      areaBasis: { basis, projectedAreaM2: projected, pitchDegrees: pitch, formula: "" } });

  it("prints each area's basis under its quantity in the measurement list", () => {
    const html = render({}, [slab, roof], [
      areaRow("Room A", slab.id, "plan", 20, 20, null),
      areaRow("Roof plane 1", roof.id, "sloped-surface", 32.47, 30, 22.5),
      areaRow("Roof plane 2", roof.id, "not-established", null, 30, null),
      areaRow("Area 4", null, "not-established", null, null, null),
    ]);
    assert.match(html, /20\.00 m²<small class="takeoff-muted" data-area-basis="plan">Plan area<\/small>/);
    assert.match(html, /32\.47 m²<small class="takeoff-muted" data-area-basis="sloped-surface">Sloped roof surface at 22\.5° pitch<\/small>/);
    assert.match(html, /not counted<\/span><small class="takeoff-warning" data-area-basis="not-established">Roof surface not established: the plan area is not the quantity<\/small>/);
    assert.match(html, /not counted<\/span><small class="takeoff-warning" data-area-basis="not-established">Basis not established<\/small>/);
  });

  it("says in the item row what its counted areas rest on, and flags an item that adds plan areas and sloped roof surfaces", () => {
    const html = render({
      areaBases: new Map([
        [slab.id, { plan: { count: 2, areaM2: 32.5 }, sloped: { count: 0, areaM2: 0 }, mixed: false }],
        [roof.id, { plan: { count: 1, areaM2: 20 }, sloped: { count: 1, areaM2: 32.47 }, mixed: true }],
      ]),
    }, [slab, roof], [areaRow("Room A", slab.id, "plan", 20, 20, null)]);
    assert.match(html, /<span class="takeoff-muted" data-item-area-basis="plan">Basis: plan area<\/span>/);
    assert.match(html, /<span class="takeoff-warning" data-item-area-basis="mixed">Adds 1 plan area \(20\.00 m²\) and 1 sloped roof surface \(32\.47 m²\)\. A plan area and a sloped roof surface are different measures: check that this item should add them\.<\/span>/);
    const sloped = render({ areaBases: new Map([[roof.id, { plan: { count: 0, areaM2: 0 }, sloped: { count: 3, areaM2: 90 }, mixed: false }]]) }, [roof], []);
    assert.match(sloped, /data-item-area-basis="sloped-surface">Basis: sloped roof surface<\/span>/);
    assert.doesNotMatch(render({}, [slab], []), /data-item-area-basis/, "nothing is said without the bases");
  });
});

// T-05 (2026-10-30): the module behind the item row's basis. Its tests live here so no new suite is added to the shared manifest.
const basisFloor: TakeoffItem = { id: "i-floor", name: "Floor", kind: "area", wastePercent: 0, note: "" };
const basisRoof: TakeoffItem = { id: "i-roof", name: "Roof", kind: "area", wastePercent: 0, note: "" };
const basisFence: TakeoffItem = { id: "i-fence", name: "Fence", kind: "length", wastePercent: 0, note: "" };

const basisArea = (id: string, itemId: string | null, basis: "plan" | "sloped-surface" | "not-established", quantity: number | null): TakeoffMeasurement => ({
  entityType: "area", entityId: id, label: id, sheet: 0, kind: "area", unit: "m²", quantity, quantityOrigin: "manual", reason: quantity === null ? "not measured" : null, itemId,
  areaBasis: { basis, projectedAreaM2: basis === "not-established" ? null : 10, pitchDegrees: basis === "sloped-surface" ? 22.5 : null, formula: "" },
});

const basisTotals = (items: TakeoffItem[], over: Partial<Pick<TakeoffTotals, "overlapPairs" | "overlapIssues">> = {}) =>
  ({ items: items.map((item) => ({ item })), overlapPairs: [], overlapIssues: [], ...over }) as unknown as Pick<TakeoffTotals, "items" | "overlapPairs" | "overlapIssues">;

const basisPair = (left: string, right: string, decision: TakeoffOverlapPair["decision"]): TakeoffOverlapPair => ({
  id: `${left}-${right}`, projectId: "p", documentId: "d", sourceSha256: "a".repeat(64), sheet: 0, itemId: basisFloor.id,
  left: { entityType: "area", entityId: left, label: left, quantity: 10, geometryFingerprint: "b".repeat(64) },
  right: { entityType: "area", entityId: right, label: right, quantity: 10, geometryFingerprint: "c".repeat(64) },
  decision,
});

describe("T-05: the basis of the areas an item counts (takeoffAreaBasis.ts)", () => {
  it("says an item counts only plan areas, or only sloped roof surfaces, with their number and sum", () => {
    const bases = itemAreaBases(basisTotals([basisFloor, basisRoof]), [basisArea("a1", basisFloor.id, "plan", 20), basisArea("a2", basisFloor.id, "plan", 12.5), basisArea("a3", basisRoof.id, "sloped-surface", 32.47)]);
    assert.deepEqual(bases.get(basisFloor.id), { plan: { count: 2, areaM2: 32.5 }, sloped: { count: 0, areaM2: 0 }, mixed: false });
    assert.deepEqual(bases.get(basisRoof.id), { plan: { count: 0, areaM2: 0 }, sloped: { count: 1, areaM2: 32.47 }, mixed: false });
  });

  it("flags an item that adds plan areas and sloped roof surfaces together", () => {
    const bases = itemAreaBases(basisTotals([basisFloor]), [basisArea("a1", basisFloor.id, "plan", 20), basisArea("a2", basisFloor.id, "sloped-surface", 32.47)]);
    assert.deepEqual(bases.get(basisFloor.id), { plan: { count: 1, areaM2: 20 }, sloped: { count: 1, areaM2: 32.47 }, mixed: true });
  });

  it("counts an area as the item's total does: not one without a quantity, not established, unassigned or not an area", () => {
    const run: TakeoffMeasurement = { entityType: "run", entityId: "r1", label: "r1", sheet: 0, kind: "length", unit: "m", quantity: 5, quantityOrigin: "manual", reason: null, itemId: basisFence.id };
    const bases = itemAreaBases(basisTotals([basisFloor, basisFence]), [
      basisArea("a1", basisFloor.id, "plan", 20),
      basisArea("a2", basisFloor.id, "sloped-surface", null),
      basisArea("a3", basisFloor.id, "not-established", null),
      basisArea("a4", null, "sloped-surface", 30),
      basisArea("a5", "i-gone", "sloped-surface", 30),
      run,
    ]);
    assert.deepEqual([...bases.keys()], [basisFloor.id]);
    assert.deepEqual(bases.get(basisFloor.id), { plan: { count: 1, areaM2: 20 }, sloped: { count: 0, areaM2: 0 }, mixed: false });
  });

  it("leaves out an area held for overlap review or excluded as a duplicate, and counts one reviewed as distinct", () => {
    const measurements = [basisArea("a1", basisFloor.id, "plan", 20), basisArea("a2", basisFloor.id, "sloped-surface", 25), basisArea("a3", basisFloor.id, "sloped-surface", 26)];
    const held = itemAreaBases(basisTotals([basisFloor], { overlapPairs: [basisPair("a1", "a2", null)] }), measurements);
    assert.deepEqual(held.get(basisFloor.id), { plan: { count: 0, areaM2: 0 }, sloped: { count: 1, areaM2: 26 }, mixed: false }, "both areas of an undecided pair are held");
    const excluded = itemAreaBases(basisTotals([basisFloor], { overlapPairs: [basisPair("a2", "a3", "exclude-left")] }), measurements);
    assert.deepEqual(excluded.get(basisFloor.id), { plan: { count: 1, areaM2: 20 }, sloped: { count: 1, areaM2: 26 }, mixed: true }, "the excluded one is left out");
    const distinct = itemAreaBases(basisTotals([basisFloor], { overlapPairs: [basisPair("a1", "a2", "include-both")] }), measurements);
    assert.deepEqual(distinct.get(basisFloor.id), { plan: { count: 1, areaM2: 20 }, sloped: { count: 2, areaM2: 51 }, mixed: true });
    const incomplete = itemAreaBases(basisTotals([basisFloor], { overlapIssues: [{ entityKeys: ["area:a1", "area:a2", "area:a3"] }] as never }), measurements);
    assert.equal(incomplete.get(basisFloor.id), undefined, "an incomplete scan holds them all");
  });
});
