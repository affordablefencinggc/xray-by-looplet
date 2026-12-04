import assert from "node:assert/strict";
import { registerHooks } from "node:module";
const url = new URL("../../../src/studio/industries/structural/barDrawingComparison.ts", import.meta.url).href;
const modes = {
  scale: ['(unit === "m" ? 1000n : 1n)', "1n"],
  totals: ['rows.every(row => row.status === "matching")', "total(schedule) === total(drawing)"],
};
const chosen = process.env.S13_PROOF_MUTATION;
if (!Object.hasOwn(modes, chosen)) throw Error("Set S13_PROOF_MUTATION to scale or totals.");
const [original, replacement] = modes[chosen];
registerHooks({ load(id, context, nextLoad) {
  const loaded = nextLoad(id, context);
  if (id !== url) return loaded;
  const code = Buffer.from(loaded.source).toString("utf8");
  assert.equal(code.split(original).length, 2);
  process.stderr.write("S-13 deliberately supplied the " + chosen + " mutation.\n");
  return { ...loaded, source: code.replace(original, replacement) };
} });
