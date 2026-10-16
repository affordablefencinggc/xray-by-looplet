import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { CadQuantitiesList as CadQuantitiesListType } from "./CadQuantitiesList.tsx";
import type { parseTakeoff as ParseTakeoffType } from "./takeoffResult.ts";
import type { parseViewMap as ParseViewMapType } from "./cadViewMap.ts";

// Transpile the component and its pure siblings in isolation, as the other
// component tests in this repo do, so no store or browser is needed.
const here = dirname(fileURLToPath(import.meta.url));
const cacheRoot = resolve("node_modules/.cache");
mkdirSync(cacheRoot, { recursive: true });
const dir = mkdtempSync(join(cacheRoot, "cad-quantities-test-"));
const compile = (file: string, out: string) => {
  const source = readFileSync(join(here, file), "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    fileName: file,
  }).outputText.replace(/\.ts"\)/g, '.js")');
  writeFileSync(join(dir, out), js);
};
compile("cadViewMap.ts", "cadViewMap.js");
compile("takeoffResult.ts", "takeoffResult.js");
compile("CadQuantitiesList.tsx", "CadQuantitiesList.js");

const require = createRequire(import.meta.url);
let CadQuantitiesList: typeof CadQuantitiesListType;
let parseTakeoff: typeof ParseTakeoffType;
let parseViewMap: typeof ParseViewMapType;

before(() => {
  CadQuantitiesList = require(join(dir, "CadQuantitiesList.js")).CadQuantitiesList;
  parseTakeoff = require(join(dir, "takeoffResult.js")).parseTakeoff;
  parseViewMap = require(join(dir, "cadViewMap.js")).parseViewMap;
});
after(() => rmSync(dir, { recursive: true, force: true }));

const sheet = {
  schema: "xray.view-map/v1", kind: "cad", source: "house.dxf",
  pages: [{ n: 1, widthPt: 2000, heightPt: 1400, ratio: "1:50", mmPerPt: 17.64, unit: "mm", unitBasis: "block name WIN_1200MM", unitVerified: true, unitMismatch: false }],
  handles: { "9B": [10, 10, 40, 40], "9D": [60, 10, 90, 40], "9F": [110, 10, 140, 40] },
};

const takeoff = {
  quantities: [
    { id: "q-door", trade: "openings", item: "DOOR_900MM", qty: 5, unit: "ea", formula: "count(INSERT DOOR_900MM, recursive)",
      tier: "reconciled", notes: "", evidence: ["9B", "9D", "9F"], order_qty: null, allowances: [], purchase: [] },
    { id: "q-fence", trade: "fencing", item: "fence line", qty: 72, unit: "lm", formula: "sum of 1 drawn fence run(s) = 72.0 lm",
      tier: "single-source", notes: "", evidence: [], order_qty: 76.6,
      allowances: [{ name: "wastage", factor: 0.065, source: "wastage 6.5% (default)" }],
      purchase: [{ stock_length_m: 12, count: 7, ordered_m: 84, offcut_m: 7.4, source: "stock lengths" }] },
    { id: "q-cladding", trade: "cladding", item: "wall cladding", qty: 183.456, unit: "m2", formula: "area", tier: "needs-human",
      notes: "confirm openings", evidence: [], order_qty: null, allowances: [], purchase: [] },
  ],
  checks: [
    { id: "c-ok", kind: "cross-sheet", status: "pass", detail: "6000+3500 = 9500 matches", delta: 0, evidence: [] },
    { id: "c-bad", kind: "unit-unverified", status: "flag", detail: "unit rests only on the header", delta: null, evidence: ["9B"] },
  ],
  review: [{ ref: "q-fence", reason: "no posts drawn; spacing is assumed" }],
  entities: [],
};

function render(defaultOpenId: string | null = null) {
  const view = parseTakeoff(takeoff, parseViewMap(sheet))!;
  return renderToStaticMarkup(
    React.createElement(CadQuantitiesList, { view, onShowEvidence: () => {}, defaultOpenId }),
  );
}

describe("CadQuantitiesList", () => {
  it("shows each quantity with its confidence tier and display units", () => {
    const html = render();
    assert.match(html, /DOOR_900MM/);
    assert.match(html, /Reconciled/);
    assert.match(html, /Single source/);
    assert.match(html, /Needs review/);
    assert.match(html, />5 ea</, "counts are whole numbers");
    assert.match(html, /183\.46 m²/, "engine m2 is shown as m²");
  });

  it("summarises by tier and groups by trade", () => {
    const html = render();
    assert.match(html, /<strong>3<\/strong><span>quantities<\/span>/);
    assert.match(html, /<strong>1<\/strong><span>reconciled<\/span>/);
    assert.match(html, /<strong>1<\/strong><span>need review<\/span>/);
    for (const trade of ["openings", "fencing", "cladding"]) assert.match(html, new RegExp(`aria-label="${trade}"`));
  });

  it("lists flagged checks before passing ones, and the review items", () => {
    const html = render();
    assert.ok(html.indexOf("Flag · unit-unverified") < html.indexOf("Pass · cross-sheet"));
    assert.match(html, /no posts drawn; spacing is assumed/);
    assert.match(html, /Needs review · 1/);
  });

  it("an expanded quantity shows how it was derived and offers to ring its evidence", () => {
    const html = render("q-door");
    assert.match(html, /count\(INSERT DOOR_900MM, recursive\)/);
    assert.match(html, /Show 3 places on the sheet/);
  });

  it("an expanded quantity shows allowances and the stock-length purchase plan", () => {
    const html = render("q-fence");
    assert.match(html, /Allowances: wastage 6\.5% \(default\)</, "the engine's own wording is not repeated");
    assert.doesNotMatch(html, /wastage 6\.5% \(wastage/);
    assert.match(html, /Buy 7 × 12 m = 84 m, 7\.4 m offcut/);
    assert.match(html, /order 76\.60 lm/);
  });

  it("states the rate when the engine's source text does not", () => {
    const view = parseTakeoff({
      quantities: [{ id: "q", trade: "t", item: "sheet", qty: 10, unit: "m2", tier: "single-source", evidence: [],
        allowances: [{ name: "laps", factor: 0.1, source: "manufacturer data" }] }],
    }, null)!;
    const html = renderToStaticMarkup(React.createElement(CadQuantitiesList, { view, onShowEvidence: () => {}, defaultOpenId: "q" }));
    assert.match(html, /Allowances: laps 10% \(manufacturer data\)</);
  });

  it("says plainly when a figure cites nothing on the sheet", () => {
    const html = render("q-fence");
    assert.match(html, /No place on the sheet is cited for this figure/);
    assert.doesNotMatch(html, /on the sheet<\/button>/);
  });

  it("does not claim it computed anything itself", () => {
    const html = render();
    assert.match(html, /Counted and measured by the engine from the original drawing/);
  });

  it("an empty takeoff says no pack recognised quantities", () => {
    const view = parseTakeoff({ quantities: [], checks: [{ id: "c", kind: "k", status: "pass", detail: "ok", evidence: [] }] }, null)!;
    const html = renderToStaticMarkup(React.createElement(CadQuantitiesList, { view, onShowEvidence: () => {} }));
    assert.match(html, /No trade pack recognised quantities in this drawing/);
  });
});
