// Load with --import to test whether the benchmark detects a lost settlement intercept.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
const engineUrl = new URL("../../../src/studio/industries/structural/foundationInteraction.ts", import.meta.url).href;
const original = "lowerSettlement * span + (upperSettlement - lowerSettlement) * (load - lowerLoad)";
const broken = "(upperSettlement - lowerSettlement) * (load - lowerLoad)";
registerHooks({
  load(url, context, nextLoad) {
    const loaded = nextLoad(url, context);
    if (url !== engineUrl) return loaded;
    const code = Buffer.from(loaded.source).toString("utf8");
    assert.equal(code.split(original).length, 2);
    process.stderr.write("S-10 negative control removed the lower settlement from interpolation.\n");
    return { ...loaded, source: code.replace(original, broken) };
  },
});
