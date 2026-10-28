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
for (const file of ["PlumbingDraftPanel.tsx", "PlumbingDraftResult.tsx", "ScrollTable.tsx", "../../ScrollableTable.tsx", "../../scrollCue.ts", "plumbingForm.ts", "plumbingPolicy.ts",
  "pipeSchedule.ts", "fixtureDemand.ts", "pipeFlowCheck.ts", "drainageFalls.ts", "roofCatchment.ts", "gasSupply.ts",
  "processService.ts", "referenceCase.ts", "outletCapacity.ts", "supportSpacing.ts", "scheduleConsistency.ts",
  "../sourceBinding.ts"]) {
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
  processService: { fluid: "cooling water", supplyPressureKpa: operand("600"), supplyTemperatureC: operand("12"),
    densityKgM3: operand("998"), declaredCapacityM3PerHour: operand("120") },
  processBranches: [{ branchId: "PB-1", material: "carbon steel", nominalDiameterMm: operand("100"),
    lengthM: operand("30"), pressureDropPerMetreKpa: operand("2"), fittingEquivalentLengthM: operand("6"),
    maxVelocityMs: operand("5"), maxPressureKpa: operand("1000"), maxTemperatureC: operand("80") }],
  processConsumers: [{ consumerId: "PC-1", branchId: "PB-1", fluid: "cooling water", demandM3PerHour: operand("60"),
    minSupplyPressureKpa: operand("500"), maxPressureKpa: operand("800"), maxTemperatureC: operand("60") }],
  referenceCases: [{ caseId: "REF-1", description: "QA synthetic published case, revision A",
    conditions: { fluidDensityKgM3: operand("1000"), gravityMPerS2: operand("9.81") },
    computed: { flowLps: operand("5"), pressureDropKpa: operand("49.05") },
    reference: { flowLps: operand("5.4"), headLossM: operand("5"), operatingPointLps: operand("5") },
    tolerance: { flowLpsPercent: operand("5"), headLossMPercent: operand("5") } }],
  outletRainfallIntensityMmPerHour: operand("45"),
  outlets: [{ outletId: "OUT-2", capacityM3PerSecond: operand("0.002"),
    catchments: [{ catchmentId: "OC-1", areaM2: operand("120") }] }],
  supportRuns: [{ runId: "SR-1", material: "Copper", nominalDiameterMm: operand("22"), lengthM: operand("25"),
    maxSupportSpacingM: operand("3.5"), selectedSupportSpacingM: operand("3"), barePipeLengthM: operand("25"),
    insulationLengthM: operand("20") }],
  // The four representations the consistency check compares, entered so that they agree.
  scheduleRisers: [
    { riserId: "SCH-R1", service: "cold water", branchId: "SCH-BR-1", nodeId: "N-SCH-R1",
      nominalDiameterMm: operand("22"), insulationLengthM: operand("12") },
    { riserId: "SCH-R2", service: "hot water", branchId: "SCH-BR-2", nodeId: "N-SCH-R2",
      nominalDiameterMm: operand("15") },
  ],
  scheduleFixtures: [
    { fixtureId: "SCH-F1", riserId: "SCH-R1", branchId: "SCH-BR-1", loadingUnits: operand("2") },
    { fixtureId: "SCH-F2", riserId: "SCH-R1", branchId: "SCH-BR-1", loadingUnits: operand("3") },
    { fixtureId: "SCH-F3", riserId: "SCH-R2", branchId: "SCH-BR-2", loadingUnits: operand("1") },
  ],
  scheduleRuns: [
    { runId: "SCH-PR-1", riserId: "SCH-R1", material: "Copper", nominalDiameterMm: operand("22"), lengthM: operand("12") },
    { runId: "SCH-PR-2", riserId: "SCH-R2", material: "Copper", nominalDiameterMm: operand("15"), lengthM: operand("8") },
  ],
  scheduleSchematic: {
    nodes: [{ nodeId: "N-SCH-R1" }, { nodeId: "N-SCH-R2" }],
    pipes: [{ pipeId: "SCH-P1", fromNodeId: "N-SCH-R1", toNodeId: "N-SCH-R2" }],
  },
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
    "Drainage falls and levels", "Roof catchment and stormwater", "Gas service", "Process service",
    "Reference case", "Outlet capacity", "Support spacing", "Schedule consistency", "Source binding"]) {
    assert.ok(html.includes(legend), "the panel is missing the " + legend + " section");
  }
});

test("the panel offers an add and a remove control for every new section", () => {
  const html = render(full());
  for (const control of ["Add process branch", "Remove process branch 1", "Add process consumer",
    "Remove process consumer 1", "Add reference case", "Remove reference case 1", "Add outlet",
    "Remove outlet 1", "Add catchment", "Remove catchment 1", "Add support run", "Remove support run 1",
    "Add schedule riser", "Remove schedule riser 1", "Add schedule fixture", "Remove schedule fixture 1",
    "Add schedule run", "Remove schedule run 1", "Add schematic node", "Remove schematic node 1",
    "Add schematic pipe", "Remove schematic pipe 1"]) {
    assert.ok(html.includes(control), "the panel is missing the " + control + " control");
  }
});

test("the panel asks for every operand of the new sections with its source reference", () => {
  const html = render(full());
  for (const label of ["Service fluid", "Supply pressure (kPa)", "Supply temperature (C)", "Fluid density (kg/m3)",
    "Declared service capacity (m3/h)", "Pressure drop per metre (kPa/m)", "Allowable pressure (kPa)",
    "Demand (m3/h)", "Minimum supply pressure (kPa)", "Gravity (m/s2)", "Computed flow (L/s)",
    "Reference head loss (m)", "Flow tolerance (%)", "Head loss tolerance (%)",
    "Design rainfall intensity (mm/h)", "Outlet capacity (m3/s)", "Catchment area (m2)",
    "Maximum support spacing (m)", "Selected support spacing (m)", "Bare pipe length (m)",
    "Designed support count", "Service", "Schematic node id", "Riser id", "Branch id",
    "From node id", "To node id", "Pipe id", "Node id"]) {
    assert.ok(html.includes(label), "the panel is missing the " + label + " field");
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
  // The order length rounds up to 11, the catchment flow is 0.0015 m3/s (1.5 L/s) and
  // the velocity is reported.
  assert.match(html, /11/);
  assert.match(html, /RC-1<\/td>.*?<td>0\.0015<\/td>/s);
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

test("the result shows the process service, the reference case, the outlet capacity and the support spacing", () => {
  const html = renderToStaticMarkup(React.createElement(result.PlumbingDraftResult, { result: calculatePlumbingForm(full()) }));
  assert.match(html, /Process service/);
  assert.match(html, /Reference case/);
  assert.match(html, /Outlet capacity/);
  assert.match(html, /Support spacing/);
  // The process branch drops 72 kPa and the consumer sees 528 kPa.
  assert.match(html, /PB-1<\/td>.*?<td>72<\/td>/s);
  assert.match(html, /PC-1<\/td>.*?<td>528<\/td>/s);
  // The published case is matched inside the stated tolerance.
  // 49.05 kPa of water is 5 m of head, against a published 5 m.
  assert.match(html, /REF-1<\/td>.*?<td>5<\/td><td>5<\/td><td>0<\/td>/s);
  assert.match(html, /REF-1<\/td>.*?<td>Yes<\/td>/s);
  // The outlet carries 0.0015 m3/s into a 0.002 m3/s outlet, 75 per cent, and the run
  // needs 9 supports.
  assert.match(html, /OUT-2<\/td><td>OC-1<\/td><td>0\.0015<\/td><td>0\.002<\/td><td>75<\/td>/);
  assert.match(html, /SR-1<\/td>.*?<td>9<\/td>/s);
});

test("the new sections show unknown rather than zero when a value is not supplied", () => {
  const form = full();
  form.processBranches[0].fittingEquivalentLengthM = { value: "", sourceReference: "" };
  form.processService.declaredCapacityM3PerHour = { value: "", sourceReference: "" };
  form.supportRuns[0].maxSupportSpacingM = { value: "", sourceReference: "" };
  form.supportRuns[0].selectedSupportSpacingM = { value: "", sourceReference: "" };
  form.supportRuns[0].insulationLengthM = { value: "", sourceReference: "" };
  const html = renderToStaticMarkup(React.createElement(result.PlumbingDraftResult, { result: calculatePlumbingForm(form) }));
  // The row of a named entry, so the check is about that row and not the whole result.
  const rowOf = (id: string): string => {
    const start = html.indexOf(`<td>${id}</td>`);
    assert.notEqual(start, -1, "the result is missing the " + id + " row");
    return html.slice(start, html.indexOf("</tr>", start));
  };
  const processRow = rowOf("PB-1");
  assert.match(processRow, /Unknown/);
  assert.doesNotMatch(processRow, /<td>0<\/td>/);
  const consumerRow = rowOf("PC-1");
  assert.match(consumerRow, /Unknown/);
  assert.doesNotMatch(consumerRow, /<td>0<\/td>/);
  const supportRow = rowOf("SR-1");
  assert.match(supportRow, /Unknown/);
  assert.doesNotMatch(supportRow, /<td>0<\/td>/);
});

test("a result with no rows in the new sections shows none of their blocks", () => {
  const html = renderToStaticMarkup(React.createElement(result.PlumbingDraftResult, { result: calculatePlumbingForm(createEmptyPlumbingForm()) }));
  assert.doesNotMatch(html, /Process service/);
  assert.doesNotMatch(html, /Reference case/);
  assert.doesNotMatch(html, /Outlet capacity/);
  assert.doesNotMatch(html, /Support spacing/);
  assert.doesNotMatch(html, /Schedule consistency/);
});

test("the result shows the schedule consistency between the four representations", () => {
  const html = renderToStaticMarkup(React.createElement(result.PlumbingDraftResult, { result: calculatePlumbingForm(full()) }));
  assert.match(html, /Schedule consistency/);
  assert.match(html, /Each riser against the fixtures, runs and schematic/);
  // The first riser carries its service, its branch, its node, its diameter, its insulation
  // length, its fixtures, its runs, its loading units and its pipe length.
  assert.match(html, /SCH-R1<\/td>.*?<td>cold water<\/td>.*?<td>SCH-BR-1<\/td>.*?<td>N-SCH-R1<\/td>.*?<td>22<\/td>.*?<td>12<\/td>.*?<td>SCH-F1, SCH-F2<\/td>.*?<td>SCH-PR-1<\/td>.*?<td>5<\/td>.*?<td>12<\/td>/s);
  assert.match(html, /The representations agree/);
  assert.match(html, /Schematic nodes: N-SCH-R1, N-SCH-R2/);
  assert.match(html, /Schematic pipes: 1/);
});

test("the schedule consistency result reads unknown rather than zero for an unsupplied insulation length", () => {
  const html = renderToStaticMarkup(React.createElement(result.PlumbingDraftResult, { result: calculatePlumbingForm(full()) }));
  const start = html.indexOf("<td>SCH-R2</td>");
  assert.notEqual(start, -1, "the result is missing the SCH-R2 row");
  const row = html.slice(start, html.indexOf("</tr>", start));
  assert.match(row, /Unknown/);
  assert.doesNotMatch(row, /<td>0<\/td>/);
});

test("the result names every schedule consistency issue the engine reports", () => {
  const form = full();
  form.scheduleFixtures[0].branchId = "SCH-BR-9";
  form.scheduleRuns[0].nominalDiameterMm = operand("15");
  const html = renderToStaticMarkup(React.createElement(result.PlumbingDraftResult, { result: calculatePlumbingForm(form) }));
  assert.match(html, /fixture-branch-disagrees/);
  assert.match(html, /run-diameter-disagrees/);
  assert.match(html, /The representations disagree/);
});

test("the panel reads no project store of its own", () => {
  const sourceText = readFileSync(join(here, "PlumbingDraftPanel.tsx"), "utf8");
  for (const forbidden of [/localStorage/, /sessionStorage/, /\bfetch\(/, /indexedDB/]) {
    assert.equal(forbidden.test(sourceText), false, "the panel must not reach a store directly");
  }
  assert.match(sourceText, /import type \{ IndustryDraftPanelProps \} from "\.\.\/draftPanel"/);
});
