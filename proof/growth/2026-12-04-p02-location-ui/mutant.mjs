import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// Transform only this test process's copy of the production module.
const target = new URL("../../../src/studio/procurement/supplierResearchFilters.ts", import.meta.url).href;
const replacements = {
  omit: ['...(location ? { location } : {}),', ''],
  compare: ['&& (left.location ?? "") === (right.location ?? "")', ''],
};
const replacement = replacements[process.env.XRAY_P02_UI_MUTANT];
assert.ok(replacement, "Choose the omit or compare location mutation.");

registerHooks({
  load(url, context, next) {
    const loaded = next(url, context);
    if (url !== target) return loaded;
    const source = String(loaded.source);
    const [oldLine, newLine] = replacement;
    assert.equal(source.split(oldLine).length, 2, "Expected exactly one source line to mutate.");
    return { ...loaded, source: source.replace(oldLine, newLine) };
  },
});
