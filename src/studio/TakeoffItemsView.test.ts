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
import type { TakeoffTotals, TakeoffMeasurement } from "./takeoffItems.ts";
import type { TakeoffItem } from "./domain.ts";
import type { TakeoffSourceTarget } from "./takeoffSourceLink.ts";

const here = dirname(fileURLToPath(import.meta.url));
const cacheRoot = resolve("node_modules/.cache");
mkdirSync(cacheRoot, { recursive: true });
const dir = mkdtempSync(join(cacheRoot, "takeoff-items-view-test-"));
const source = readFileSync(join(here, "TakeoffItemsView.tsx"), "utf8");
writeFileSync(
  join(dir, "TakeoffItemsView.cjs"),
  ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    fileName: "TakeoffItemsView.tsx",
  }).outputText,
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
      };
    }),
    unassigned: measurements.filter((m) => !m.itemId),
    uncounted: measurements.filter((m) => m.itemId && m.quantity === null),
  };
}

function render(over: Partial<TakeoffItemsViewProps> = {}, items: TakeoffItem[] = [fence, slab], measurements: TakeoffMeasurement[] = []) {
  const props: TakeoffItemsViewProps = {
    items, measurements, totals: totalsFor(items, measurements), sourceLinks: new Map(), sourceNavigationStatus: "", drawingName: "house.dxf", error: null,
    onAdd: () => {}, onUpdate: () => {}, onRemove: () => {}, onAssign: () => {}, onOpenSource: () => {}, onExport: () => {}, onExportEvidence: () => {}, onDismissError: () => {},
    ...over,
  };
  return renderToStaticMarkup(React.createElement(View, props));
}

describe("TakeoffItemsView", () => {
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
    assert.match(html, /Each measurement shows how its geometry was first created/);
    assert.match(html, /Model quantities are excluded until a verified model-part association exists/);
    assert.match(html, /Older record; origin was not saved\. None is assumed\./);
    assert.match(html, /<th>Measurement<\/th><th>Sheet<\/th><th>Quantity<\/th><th>Item<\/th><th>Source<\/th>/);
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
    assert.match(html, /Download evidence CSV/);
    assert.match(html, /only verified source regions; model-part IDs are not inferred/);
  });

  it("escapes item names rather than injecting them", () => {
    const evil: TakeoffItem = { id: "i-x", name: '<img src=x onerror=alert(1)>', kind: "length", wastePercent: 0, note: "" };
    const html = render({}, [evil], []);
    assert.doesNotMatch(html, /<img src=x/);
    assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  });
});
