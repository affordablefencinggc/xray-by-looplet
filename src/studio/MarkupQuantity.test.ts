import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { MarkupMeasuredQuantity, MarkupQuantity as MarkupQuantityType } from "./MarkupQuantity.tsx";

const here = dirname(fileURLToPath(import.meta.url));
const cacheRoot = resolve("node_modules/.cache");
mkdirSync(cacheRoot, { recursive: true });
const dir = mkdtempSync(join(cacheRoot, "markup-quantity-test-"));
const source = readFileSync(join(here, "MarkupQuantity.tsx"), "utf8");
const js = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX,
    esModuleInterop: true,
  },
  fileName: "MarkupQuantity.tsx",
}).outputText.replace(/\.ts"\)/g, '.js")');
writeFileSync(join(dir, "MarkupQuantity.js"), js);
// U-11: the view reads the unit choice from units.ts, compiled beside it.
writeFileSync(join(dir, "units.js"), ts.transpileModule(readFileSync(join(here, "units.ts"), "utf8"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  fileName: "units.ts",
}).outputText);


const require = createRequire(import.meta.url);
let MarkupQuantity: typeof MarkupQuantityType;
let markupQuantityMeasurements: typeof import("./MarkupQuantity.tsx").markupQuantityMeasurements;

before(() => {
  const component = require(join(dir, "MarkupQuantity.js"));
  MarkupQuantity = component.MarkupQuantity;
  markupQuantityMeasurements = component.markupQuantityMeasurements;
});
after(() => rmSync(dir, { recursive: true, force: true }));

const sketch = {
  id: "sketch-test",
  kind: "sketch" as const,
  label: "Sketch run",
  value: 9876.54,
  unit: "m",
  sheet: 0,
  points: [{ x: 0, y: 0 }, { x: 100, y: 0 }],
};

function renderSketch(sourceReady: boolean, lengthQuantity: number | null) {
  return renderToStaticMarkup(React.createElement(MarkupQuantity, {
    markup: sketch,
    sourceReady,
    lengthQuantity,
    areaQuantity: null,
    countQuantity: null,
  }));
}

describe("MarkupQuantity", () => {
  it("shows a historical run separately from live length only for its verified source", () => {
    const markup = { ...sketch, kind: "length" as const };
    const historicalRun = { grossLengthM: 5, gateDeductionM: 1, netLengthM: 4 };
    const record = { entityType: "run" as const, entityId: markup.id, quantity: null, historicalRun };
    const measured = markupQuantityMeasurements(markup, [record]);
    assert.equal(measured.lengthQuantity, null);
    const render = (sourceReady: boolean) => renderToStaticMarkup(React.createElement(MarkupQuantity, {
      markup, sourceReady, ...measured, areaQuantity: null,
    }));
    assert.equal(render(true), "Historical 4.00 m · superseded · not counted");
    assert.equal(render(false), "Unverified length");
    assert.equal(markupQuantityMeasurements(sketch, [record]).historicalRun, undefined);
  });

  it("does not expose a cached sketch scalar while the source is unready", () => {
    const html = renderSketch(false, null);
    assert.equal(html, "Unverified length");
    assert.doesNotMatch(html, /9876\.54/);
  });

  it("shows only the verified measured length for a ready sketch", () => {
    const html = renderSketch(true, 12.34);
    assert.equal(html, "12.34 m");
    assert.doesNotMatch(html, /9876\.54/);
  });

  it("T-03: shows a measured area to two decimals, like a length, never as a raw float", () => {
    const area = { id: "area-test", kind: "area" as const, label: "Area", value: 1, unit: "m²", sheet: 0, points: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }] };
    const render = (areaQuantity: number | null) => renderToStaticMarkup(React.createElement(MarkupQuantity, { markup: area, sourceReady: true, lengthQuantity: null, areaQuantity, countQuantity: null }));
    assert.equal(render(62.56776148629923), "62.57 m²");
    assert.equal(render(62.5), "62.50 m²");
    assert.equal(render(0), "0.00 m²");
    assert.equal(render(null), "Unverified area");
  });

  it("U-11: with imperial chosen, a measured length shows feet and inches and an area square feet; metric is unchanged", () => {
    const units = require(join(dir, "units.js"));
    try {
      units.chooseUnitSystem("imperial");
      // 4 m = 157.48 in = 13 ft 1.48 in, nearest 1/16 = 13' 1 1/2"; 20 m2 / 0.09290304 = 215.28 sq ft.
      assert.equal(renderToStaticMarkup(React.createElement(MarkupQuantity, { markup: sketch, sourceReady: true, lengthQuantity: 4, areaQuantity: null, countQuantity: null })), "13&#x27; 1 1/2&quot;");
      assert.equal(renderToStaticMarkup(React.createElement(MarkupQuantity, { markup: { ...sketch, kind: "area" }, sourceReady: true, lengthQuantity: null, areaQuantity: 20, countQuantity: null })), "215.28 sq ft");
    } finally { units.chooseUnitSystem("metric"); }
    assert.equal(renderToStaticMarkup(React.createElement(MarkupQuantity, { markup: sketch, sourceReady: true, lengthQuantity: 4, areaQuantity: null, countQuantity: null })), "4.00 m");
  });

  it("keeps a sketch unverified when no measured-length result exists", () => {
    assert.equal(renderSketch(true, null), "Unverified length");
  });

  it("matches a sketch quantity by both annotation ID and sketch entity type", () => {
    const measurements: MarkupMeasuredQuantity[] = [
      { entityType: "run", entityId: "sketch-test", quantity: 99 },
      { entityType: "sketch", entityId: "sketch-test", quantity: 12.34 },
    ];
    assert.deepEqual(markupQuantityMeasurements(sketch, measurements), {
      lengthQuantity: 12.34,
      countQuantity: null,
    });
    assert.deepEqual(markupQuantityMeasurements(sketch, [measurements[0]]), {
      lengthQuantity: null,
      countQuantity: null,
    });
  });

  it("matches a marker count by marker type when a gate reuses its ID", () => {
    const marker = { id: "shared-id", kind: "marker" as const };
    const measurements: MarkupMeasuredQuantity[] = [
      { entityType: "gate", entityId: marker.id, quantity: 3 },
      { entityType: "marker", entityId: marker.id, quantity: 7 },
    ];
    assert.deepEqual(markupQuantityMeasurements(marker, measurements), {
      lengthQuantity: null,
      countQuantity: 7,
    });
  });
});
