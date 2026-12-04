import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { patchSupplierAdapter } from "./adapter-preview.mjs";

const target = new URL("../../../src/lib/pricingResearch.server.ts", import.meta.url).href;
registerHooks({
  load(url, context, nextLoad) {
    if (url !== target) return nextLoad(url, context);
    return { format: "module-typescript", source: patchSupplierAdapter(readFileSync(new URL(url), "utf8")), shortCircuit: true };
  },
});
