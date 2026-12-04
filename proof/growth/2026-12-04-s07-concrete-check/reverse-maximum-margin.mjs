// Run with Node --import. Serve the predicted broken expression only to this test process.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
const moduleUrl = new URL("../../../src/studio/industries/structural/concreteMemberCheck.ts", import.meta.url).href;
const before = 'direction === "minimum" ? actual - bound : bound - actual';
const after = 'direction === "minimum" ? actual - bound : actual - bound';
registerHooks({ load(url, context, nextLoad) {
  const loaded = nextLoad(url, context);
  if (url !== moduleUrl) return loaded;
  const source = Buffer.from(loaded.source).toString("utf8");
  assert.equal(source.split(before).length, 2);
  process.stderr.write("Supplied the predicted reversed maximum margin for S-07.\n");
  return { ...loaded, source: source.replace(before, after) };
} });
