import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { patchTypedConditionDisplay, worksheetDisplayPath } from "./worksheet-preview.mjs";

// Run the real JSX field and submit handlers with an in-memory hook state and project store.
// This exercises form behavior without a browser and leaves visual checks to the browser receipt.
const slots = [];
let cursor = 0;
const harness = {
  useId: () => "fixture-form",
  useEffect: () => {},
  useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
  useState(initial) {
    const slot = cursor++;
    if (slot === slots.length) slots.push(typeof initial === "function" ? initial() : initial);
    return [slots[slot], value => { slots[slot] = typeof value === "function" ? value(slots[slot]) : value; }];
  },
};
globalThis.p05FormHooks = harness;
const reactHooks = "data:text/javascript," + encodeURIComponent("export const {useId,useEffect,useState,useSyncExternalStore}=globalThis.p05FormHooks");
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "react" && ["/TypedRateForm.tsx", "/units.ts"].some(path => context.parentURL?.endsWith(path))) {
      return { url: reactHooks, shortCircuit: true };
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (!url.endsWith("/TypedRateForm.tsx")) return next(url, context);
    const result = ts.transpileModule(readFileSync(new URL(url), "utf8"), { fileName: fileURLToPath(url), compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext,
    } });
    return { format: "module", source: result.outputText, shortCircuit: true };
  },
});
const records = new Map();
const store = {
  getItem: key => records.get(key) ?? null,
  setItem: (key, text) => { records.set(key, text); },
  removeItem: key => { records.delete(key); },
};
Object.defineProperty(globalThis, "localStorage", { value: store, configurable: true });
const { TypedRateForm } = await import("../../../src/studio/pricing/TypedRateForm.tsx");
const { readTypedRateDraft, writeTypedRateDraft } = await import("../../../src/studio/pricing/typedRateDraft.ts");
const { addTypedPricedLine } = await import("../../../src/studio/pricing/typedRate.ts");
const { persistPriceBooks, readPriceBooks, resolvePricedLine } = await import("../../../src/studio/pricing/priceBooks.ts");
const project = "fixture-typed-rate-form";
writeTypedRateDraft(store, project, { description: "Brackets", quantity: "3", unit: "ea", rate: "12.50", taxBasis: "exclusive", taxPercent: "10" });
let refuse = true;
let attempts = 0;
const render = () => {
  cursor = 0;
  return TypedRateForm({ jobId: project, disabled: false, onAdd: async input => {
    attempts++;
    if (refuse) return "Fixture save unavailable";
    const session = readPriceBooks(store, project);
    const added = await addTypedPricedLine(session.value, input, { today: "2026-12-04", now: "2026-12-04T01:00:00.000Z" });
    persistPriceBooks(store, session, added.library);
    return null;
  } });
};
function fields(node) {
  if (Array.isArray(node)) return node.flatMap(fields);
  if (!node?.props) return [];
  return [node, ...fields(node.props.children)];
}
const supplied = { pack: "Carton of 6", stock: "3 days", delivery: 'Call before delivery, ring "Stores"' };
for (const [key, value] of Object.entries(supplied)) {
  const field = fields(render()).find(node => node.props["data-typed-rate-condition"] === key);
  assert.equal(field.type, "textarea");
  assert.equal(field.props.maxLength, 200);
  field.props.onChange({ target: { value } });
}
assert.deepEqual(readTypedRateDraft(store, project).conditions, supplied);
const submit = () => render().props.onSubmit({ preventDefault() {} });
await submit();
assert.equal(attempts, 1);
assert.deepEqual(readTypedRateDraft(store, project).conditions, supplied);
assert.equal(readPriceBooks(store, project).value.worksheet.length, 0);
console.log("PASS refused save retained all three textarea values and created zero priced lines");
refuse = false;
await submit();
assert.equal(attempts, 2);
const reopened = readPriceBooks(store, project).value;
const line = resolvePricedLine(reopened, reopened.worksheet[0]);
assert.deepEqual(line.row.conditions, supplied);
assert.equal(line.amount, "37.50");
assert.deepEqual(readTypedRateDraft(store, project), { description: "", quantity: "", rate: "", unit: "ea", taxBasis: "exclusive", taxPercent: "10" });
assert.ok(fields(render()).filter(node => node.props["data-typed-rate-condition"]).every(node => node.props.value === ""));
console.log("PASS successful ordinary add reopened at AUD 37.50 and cleared terms, description, quantity and rate; unit and tax were retained");
const realPanel = readFileSync(new URL("../../../" + worksheetDisplayPath, import.meta.url), "utf8");
const projected = patchTypedConditionDisplay(realPanel);
assert.ok(projected.includes("(!isTypedRateSupplier(resolved.revision.metadata.supplier) || !!resolved.row.conditions)"));
assert.ok(!realPanel.includes("|| !!resolved.row.conditions"));
console.log("PASS proposed chief card patch applies in memory to the pinned price-book panel");
