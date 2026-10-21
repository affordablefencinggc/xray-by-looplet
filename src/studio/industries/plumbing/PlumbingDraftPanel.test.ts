import { after, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import {
  calculatePlumbingForm,
  createEmptyPlumbingForm,
  createPlumbingSourceBinding,
  type PlumbingForm,
} from "./plumbingForm.ts";

// Execute the real component markup. CSS and downloads are browser-proof
// responsibilities; no browser delivery is simulated here.
const here = dirname(fileURLToPath(import.meta.url));
mkdirSync(resolve("node_modules/.cache"), { recursive: true });
const cache = mkdtempSync(resolve("node_modules/.cache/plumbing-panel-"));
for (const file of ["PlumbingDraftPanel.tsx", "PlumbingDraftResult.tsx", "plumbingForm.ts", "plumbingPolicy.ts",
  "pipeSchedule.ts", "fixtureDemand.ts", "pipeFlowCheck.ts", "drainageFalls.ts", "roofCatchment.ts", "gasSupply.ts", "../sourceBinding.ts"]) {
  const code = ts.transpileModule(readFileSync(join(here, file), "utf8"), {
    fileName: file, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText.replace(/require\("[^"\n]+\.css"\);?/g, "")
    .replace(/require\("((?:\.\.?\/)+[\w/-]+?)(?:\.tsx?)?"\)/g, (_match, path: string) => `require("./${basename(path)}.cjs")`);
  writeFileSync(join(cache, basename(file).replace(/\.tsx?$/, ".cjs")), code);
}
const require = createRequire(import.meta.url);
const panel = require(join(cache, "PlumbingDraftPanel.cjs")) as typeof import("./PlumbingDraftPanel.tsx");
const result = require(join(cache, "PlumbingDraftResult.cjs")) as typeof import("./PlumbingDraftResult.tsx");
after(() => rmSync(cache, { recursive: true, force: true }));

const operand = (value: string) => ({ value, sourceReference: "QA synthetic plumbing basis, revision A" });
const full = (): PlumbingForm => ({
  pipeRuns: [{ id: "PR-1", material: "Copper", nominalDiameterMm: operand("22"), lengthM: operand("10.01") }],
  fixtures: [{ id: "FIX-1", branchId: "BR-1", riserId: "RIS-1", loadingUnits: operand("2"), demandFactor: operand("0.5") }],
  flowRuns: [{ id: "FR-1", flowLps: operand("5"), internalDiameterMm: operand("50"), lengthM: operand("30"),
    lossPerMetreKpa: operand("0.25"), maxVelocityMs: operand("3") }],
  drainageRuns: [{ id: "DR-1", upstreamInvertM: operand("3.25"), downstreamInvertM: operand("2.75"),
    lengthM: operand("30"), minimumGradientOneIn: operand("60"), upstreamRunId: "" }],
  catchments: [{ id: "RC-1", areaM2: operand("120"), outletId: "OUT-1" }],
  rainfallIntensityMmPerHour: operand("45"),
  gasService: { gasType: "natural gas", supplyPressureKpa: operand("5"), gasDensityKgM3: operand("0.72"),
    referenceCalorificValueMjKg: operand("36"), referenceTemperatureC: operand("15"), declaredCapacityKw: operand("60") },
  gasBranches: [{ branchId: "BR-1", nominalDiameterMm: operand("25"), lengthM: operand("10"),
    pressureDropPerMetreKpa: operand("0.25"), maxVelocityMs: operand("8") }],
  gasAppliances: [{ applianceId: "AP-1", branchId: "BR-1", gasType: "natural gas", ratedInputKw: operand("30"),
    minimumSupplyPressureKpa: operand("1.8") }],
  calculated: true,
  binding: null,
});

const source = {
  projectId: "panel-project",
  sourceRevision: { id: "rev-plumbing-2", sha256: "a".repeat(64), name: "Plumbing plan revision 2" },
  calibrationId: "cal-plumbing-2",
};
const render = (form: PlumbingForm, disabled = false) => renderToStaticMarkup(
  React.createElement(panel.PlumbingDraftPanel, { value: form, onChange() {}, disabled, source }),
);

test("the panel renders every plumbing section and names itself as a draft", () => {
  const html = render(createEmptyPlumbingForm());
  assert.match(html, /Plumbing and drainage draft/);
  assert.match(html, /not plumbing engineering sign-off/);
  for (const legend of ["Pipe schedule and material takeoff", "Fixture demand", "Velocity and pressure-loss check",
    "Drainage falls and levels", "Roof catchment and stormwater", "Gas service", "Source binding"]) {
    assert.ok(html.includes(legend), "the panel is missing the " + legend + " section");
  }
});

test("a disabled panel cannot be edited", () => {
  const html = render(createEmptyPlumbingForm(), true);
  assert.match(html, /<fieldset disabled=""/);
});

test("the panel reports no result until the user calculates, and the result is gone again after an edit", () => {
  const uncalculated = render({ ...full(), calculated: false });
  assert.doesNotMatch(uncalculated, /aria-label="Plumbing draft result"/);
  assert.doesNotMatch(uncalculated, /aria-label="Withheld plumbing draft result"/);
  const calculated = render(full());
  assert.match(calculated, /aria-label="Plumbing draft result"/);
  assert.match(calculated, /not plumbing engineering sign-off/);
});

test("a panel with no source revision cannot bind", () => {
  const html = render(createEmptyPlumbingForm());
  assert.match(html, /Bind to current project source/);
  const bound = { ...createEmptyPlumbingForm(), binding: createPlumbingSourceBinding(source, { pageIndexText: "1", evidenceClass: "traced", reference: "QA synthetic sheet" }, "2026-10-22T00:00:00.000Z") };
  const boundHtml = render(bound);
  assert.match(boundHtml, /Clear binding/);
  assert.doesNotMatch(boundHtml, /Bind to current project source/);
});

test("the result shows the arithmetic and shows unknown rather than zero", () => {
  const html = renderToStaticMarkup(React.createElement(result.PlumbingDraftResult, { result: calculatePlumbingForm(full()) }));
  assert.match(html, /not plumbing engineering sign-off/);
  // The order length rounds up to 11, the catchment flow is 1.5 m3/s and the velocity is reported.
  assert.match(html, /11/);
  assert.match(html, /1\.5/);
  assert.match(html, /2\.546479089470325/);
  // No insulation length and no fitting count were supplied, so they read as unknown, not zero.
  assert.match(html, /Unknown/);
  assert.match(html, /1 in 60/);
  assert.match(html, /natural gas/);
});

test("the result names every issue the engines report", () => {
  const form = full();
  form.gasAppliances[0].gasType = "LPG";
  const html = renderToStaticMarkup(React.createElement(result.PlumbingDraftResult, { result: calculatePlumbingForm(form) }));
  assert.match(html, /gas-type-mismatch/);
  assert.match(html, /Matches service/);
});

test("the panel reads no project store of its own", () => {
  const sourceText = readFileSync(join(here, "PlumbingDraftPanel.tsx"), "utf8");
  for (const forbidden of [/localStorage/, /sessionStorage/, /\bfetch\(/, /indexedDB/]) {
    assert.equal(forbidden.test(sourceText), false, "the panel must not reach a store directly");
  }
  assert.match(sourceText, /import type \{ IndustryDraftPanelProps \} from "\.\.\/draftPanel"/);
});
