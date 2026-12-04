import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const target = new URL("../../../src/studio/procurement/supplierResearchFilters.ts", import.meta.url).href;
const branch = "if (!submitted.includeDomains?.length && !submitted.excludeDomains?.length)";
registerHooks({
  load(url, context, next) {
    const loaded = next(url, context);
    if (url !== target) return loaded;
    const source = String(loaded.source);
    assert.equal(source.split(branch).length, 2);
    return { ...loaded, source: source.replace(branch, "if (true)") };
  },
});
