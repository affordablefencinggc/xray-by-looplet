import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

// Run a single predicted negative control. This process uses the ordinary provider path without a budget.
const target = new URL("../../../src/lib/pricingResearchBudget.server.ts", import.meta.url).href;
registerHooks({
  load(url, context, next) {
    if (url !== target) return next(url, context);
    const source = readFileSync(new URL(url), "utf8");
    const guarded = "await searchSupplierProducts(raw, { ...options, fetcher: guardedFetch })";
    assert.equal(source.split(guarded).length, 2);
    return { format: "module-typescript", source: source.replace(guarded, "await searchSupplierProducts(raw, options)"), shortCircuit: true };
  },
});
