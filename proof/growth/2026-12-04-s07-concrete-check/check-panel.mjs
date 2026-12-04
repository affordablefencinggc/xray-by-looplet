import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const panelUrl = new URL("../../../src/studio/industries/structural/ConcreteMemberCheckPanel.tsx", import.meta.url);
registerHooks({
  load(url, context, nextLoad) {
    if (url !== panelUrl.href) return nextLoad(url, context);
    const compiled = ts.transpileModule(readFileSync(panelUrl, "utf8"), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX },
    });
    return { shortCircuit: true, format: "module", source: compiled.outputText };
  },
});
const { ConcreteMemberCheckPanel } = await import(panelUrl);
const { concreteMemberDraftSchema } = await import("../../../src/studio/industries/structural/concreteMemberCheck.ts");
const { reinforced, prestressed } = JSON.parse(readFileSync(new URL("./fixtures.json", import.meta.url), "utf8"));
function render(value, disabled = false) {
  return renderToStaticMarkup(createElement(ConcreteMemberCheckPanel, {
    value: concreteMemberDraftSchema.parse(value), disabled,
    onChange() { throw new Error("Rendering a record must not write to it."); },
  }));
}
const rc = render(reinforced);
for (const expected of ["data-concrete-member-check", "data-s07-result", "375.375", "-0.025", "1.25", "SYN bar schedule A1 (rev 2)", "SYN calculation table 2 (rev 3)", "SYN drawing D4 (rev B)", "SYN criteria table 5 (rev C)"]) assert.ok(rc.includes(expected), expected);
assert.doesNotMatch(rc, /<details|<form|Effective prestress/);
console.log("Reinforced fixture rendered three comparisons, their drawing revisions and immediately open fields.");
const pt = render(prestressed, true);
for (const expected of ["<fieldset disabled", "Effective prestress", "12.75", "38.25", "-0.005", "-1 mm"]) assert.ok(pt.includes(expected), expected);
console.log("Prestressed fixture rendered its declared loss, margins and effective force under a disabled fieldset.");
assert.doesNotMatch(render({ ...prestressed, includePassiveBars: false }), /data-s07-field="barCount"|Passive reinforcement area/);
assert.doesNotMatch(render({ ...reinforced, calculated: false }), /data-s07-result|role="alert"/);
const invalid = render({ ...prestressed, serviceSource: { reference: "SYN calculation table 2", revision: "" } });
assert.match(invalid, /role="alert"/);
assert.match(invalid, /service calculation revision/);
assert.doesNotMatch(invalid, /data-s07-result/);
console.log("Tendon-only, uncalculated and missing-revision cases rendered their expected states.");
