// This test-only loader removes one project review comparison from the in-memory module.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
const moduleUrl = new URL("../../../src/studio/industries/structural/foundationProjectBinding.ts", import.meta.url).href;
const original = "if (review.fingerprint !== structuralFingerprint(sheet))";
registerHooks({
  load(url, context, nextLoad) {
    const loaded = nextLoad(url, context);
    if (url !== moduleUrl) return loaded;
    const code = Buffer.from(loaded.source).toString("utf8");
    assert.equal(code.split(original).length, 2);
    process.stderr.write("S-10 negative control omitted the current schedule fingerprint check.\n");
    return { ...loaded, source: code.replace(original, "if (false)") };
  },
});
