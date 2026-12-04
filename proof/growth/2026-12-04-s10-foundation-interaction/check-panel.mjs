import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { Children, createElement, isValidElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const panelUrl = new URL("../../../src/studio/industries/structural/FoundationInteractionPanel.tsx", import.meta.url);
registerHooks({
  load(url, context, nextLoad) {
    if (url !== panelUrl.href) return nextLoad(url, context);
    const compiled = ts.transpileModule(readFileSync(panelUrl, "utf8"), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX },
    });
    return { shortCircuit: true, format: "module", source: compiled.outputText };
  },
});
const { FoundationInteractionPanel } = await import(panelUrl);
const { foundationInteractionDraftSchema } = await import("../../../src/studio/industries/structural/foundationInteraction.ts");
const { bindFoundationInteraction } = await import("../../../src/studio/industries/structural/foundationProjectBinding.ts");
const { recordStructuralReview } = await import("../../../src/studio/industries/structural/structuralReport.ts");
const both = JSON.parse(readFileSync(new URL("./fixtures.json", import.meta.url), "utf8"));
const sheet = JSON.parse(readFileSync(new URL("./project-schedule.json", import.meta.url), "utf8"));
const active = { projectId: "synthetic-foundation-project", structuralForm: recordStructuralReview(sheet, "Synthetic checker", "2026-12-04") };
function bound(input) {
  const result = bindFoundationInteraction(input, active);
  assert.ok(result.ok, result.error);
  return result.value;
}
const render = (value, disabled = false, context = active) => renderToStaticMarkup(createElement(FoundationInteractionPanel, {
  ...context, value: foundationInteractionDraftSchema.parse(value), disabled, onChange() { throw new Error("Rendering cannot edit the saved fixture."); },
}));
const spread = render(bound(both.spread));
assert.ok(spread.includes("Settlement source location is Table 4 / whole F1."), "Preserve the supplied settlement locator once in the result sentence.");
assert.ok(!spread.includes("Table Table 4 / whole F1"));
for (const text of ["data-foundation-interaction", "data-s10-result", "100 kPa", "20 kPa", "10 mm", "2 mm", "SYN-GEO-17 (rev C)", "Table 2 / F1", "Table 4 / whole F1", "Table 5 / F1"]) assert.ok(spread.includes(text), text);
assert.doesNotMatch(spread, /<form|<details|data-s10-field="pileCount"/);
console.log("Spread record rendered 100 kPa pressure, 20 kPa margin, 10 mm settlement, 2 mm margin and the source revision and locators.");
console.log("Settlement source location is Table 4 / whole F1.");
const piles = render(bound(both.piles), true);
for (const text of ["<fieldset disabled", "data-s10-result", "100 kN", "10 kN", "10 mm", "SYN-P350 / toe G1", "Table 8 / whole group PG1"]) assert.ok(piles.includes(text), text);
assert.doesNotMatch(piles, /data-s10-field="areaM2"/);
console.log("Pile record rendered its matched pile designation, per-pile result and whole-group settlement in read-only mode.");
const outside = render({ ...both.piles, serviceLoadKn: "601" });
assert.match(outside, /role="alert"/);
assert.match(outside, /outside the tabulated range/);
assert.doesNotMatch(outside, /data-s10-result/);
assert.doesNotMatch(render({ ...both.spread, calculated: false }), /data-s10-result|role="alert"/);
console.log("An out-of-range request rendered an error without numerical results. The unchecked draft rendered its fields.");
assert.doesNotMatch(render(both.spread), /data-s10-result/);
const changedProject = structuredClone(active);
changedProject.structuralForm.members[0].length.value = "4";
const stale = render(bound(both.spread), false, changedProject);
assert.match(stale, /role="alert"/);
assert.match(stale, /review is out of date/);
assert.doesNotMatch(stale, /data-s10-result/);
console.log("A restored checkbox-only fixture and a previously linked fixture with a changed live schedule both withheld every figure.");

function findField(node, name) {
  if (!isValidElement(node)) return null;
  if (node.props["data-s10-field"] === name) return node;
  for (const child of Children.toArray(node.props.children)) {
    const field = findField(child, name);
    if (field) return field;
  }
  return null;
}
function invokeChange(name, value, disabled = false) {
  let next = null;
  const tree = FoundationInteractionPanel({ ...active, value: bound(both.spread), disabled, onChange(record) { next = record; } });
  const field = findField(tree, name);
  assert.ok(field, name);
  field.props.onChange({ target: { value } });
  return next;
}
const changedLoad = invokeChange("loadSource.revision", "D");
assert.equal(changedLoad.loadChecked, false);
assert.equal(changedLoad.calculated, false);
assert.equal(changedLoad.binding, null);
assert.equal(changedLoad.loadSource.revision, "D");
assert.equal(both.spread.loadSource.revision, "B");
const changedCriteria = invokeChange("settlementLimitMm", "13");
assert.equal(changedCriteria.loadChecked, true);
assert.equal(changedCriteria.calculated, false);
assert.equal(invokeChange("loadSource.revision", "D", true), null);
console.log("Controlled callbacks cleared prior results, cleared the load confirmation after a load-source revision change, and retained the original fixture.");
