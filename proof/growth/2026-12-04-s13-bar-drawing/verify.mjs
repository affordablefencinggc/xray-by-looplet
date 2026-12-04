import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { compareBarDrawing } from "../../../src/studio/industries/structural/barDrawingComparison.ts";
import { industryProjectRecordsFrom } from "../../../src/studio/industries/projectRecords.ts";
import { createEmptyStructuralForm } from "../../../src/studio/industries/structural/structuralForm.ts";
const product = "307d74b8e3091600ebd8bddbc7b61c8cd18b5619";
const evidencePath = "proof/growth/2026-12-04-s13-bar-drawing/";
const sourcePath = "src/studio/industries/structural/";
execFileSync("git", ["diff", "--quiet", product, "--", sourcePath + "barDrawingComparison.ts", sourcePath + "BarDrawingComparisonPanel.tsx",
  sourcePath + "barDrawingComparison.test.ts", "src/studio/industries/projectRecords.ts", evidencePath + "fixture.json", evidencePath + "SYN-S13-R2.pdf"]);
const fixture = JSON.parse(readFileSync(new URL("./fixture.json", import.meta.url), "utf8"));
const pdf = readFileSync(new URL("./SYN-S13-R2.pdf", import.meta.url));
assert.equal(createHash("sha256").update(pdf).digest("hex"), fixture.documents[0].sha256);
const context = { projectId: fixture.projectId, projectSources: fixture.documents, projectRecords: industryProjectRecordsFrom(fixture),
  structuralForm: { ...createEmptyStructuralForm(), bars: fixture.bars } };
const panelUrl = new URL("../../../src/studio/industries/structural/BarDrawingComparisonPanel.tsx", import.meta.url);
registerHooks({ load(url, ctx, nextLoad) {
  if (url !== panelUrl.href) return nextLoad(url, ctx);
  const source = ts.transpileModule(readFileSync(panelUrl, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  return { shortCircuit: true, format: "module", source };
} });
const { BarDrawingComparisonPanel } = await import(panelUrl);
const render = (value, ctx = context, disabled = false) => renderToStaticMarkup(createElement(BarDrawingComparisonPanel, {
  ...ctx, value, disabled, onChange() { throw Error("Rendering must not write the record."); },
}));
const output = render(fixture.draft);
for (const text of ["data-bar-drawing-comparison", "data-s13-result", "B01 / matching", "B02 / different", "B03 / schedule only", "B04 / drawing only",
  "quantity -1 bar, diameter +4 mm, cut length -15 mm", "SYN schedule A / row 2", "Sheet 1 / Table R1 / row 2", fixture.documents[0].sha256]) {
  assert.ok(output.includes(text), text);
}
assert.ok(render(fixture.draft, context, true).includes("<fieldset disabled"));
assert.ok(!render({ ...fixture.draft, calculated: false }).includes("data-s13-result"));
const stale = render(fixture.draft, { ...context, projectSources: [] });
assert.ok(stale.includes('role="alert"') && !stale.includes("data-s13-result"));
console.log("One synthetic PDF matched the registered and project SHA-256. Its B01, B02, B03 and B04 outcomes and signed differences appeared in the component.");
console.log("Its source locations survived rendering. Disabled and uncalculated drafts stayed distinct. A removed source withheld the numerical result.");
const schedule = [], drawing = [], expected = new Map();
for (let i = 1; i <= 96; i++) {
  const mark = "SYN-" + String(i).padStart(2, "0"), mm = 900 + i * 7, quantity = (i % 12) + 2;
  const quantityDelta = (i % 3) - 1, cutDelta = i % 2 ? 0 : -3;
  schedule.push({ mark, count: String(quantity), diameterMm: "12", cutLength: { value: (mm / 1000).toFixed(3), sourceReference: "Schedule " + i } });
  drawing.push({ mark, count: String(quantity + quantityDelta), diameterMm: "12", cutLengthMm: String(mm + cutDelta), locator: "Detail " + i });
  const changes = [];
  if (quantityDelta) changes.push(["quantity", String(quantityDelta)]);
  if (cutDelta) changes.push(["cut length", String(cutDelta)]);
  expected.set(mark, changes);
}
const draft = structuredClone(fixture.draft);
draft.transcriptions[0].rows = drawing.reverse();
const check = compareBarDrawing(draft, { ...context, structuralForm: { ...context.structuralForm, bars: schedule } });
assert.ok(check.ok, check.error);
assert.equal(check.record.rows.length, expected.size);
for (const row of check.record.rows) assert.deepEqual(row.changes.map(change => [change.field, change.delta]), expected.get(row.mark));
console.log("All 96 independently constructed mark comparisons retained expected signed deltas after reversing the drawing row order.");
console.log("Verified against row code " + product + " and fixture SHA-256 " + fixture.documents[0].sha256 + ".");
