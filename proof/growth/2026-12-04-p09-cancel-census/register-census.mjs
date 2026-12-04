import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { applyPatch, parsePatch } from "diff";

export const testFile = "src/studio/persistence/adversarialCancelFiles.test.ts";
export const testURL = new URL("../../../" + testFile, import.meta.url);
export const patchURL = new URL("./chief-cancel-census.patch", import.meta.url);
export const digest = data => createHash("sha256").update(data).digest("hex");

export function projectedCensus(original) {
  assert.equal(digest(original), "2c7715c59b27d795fc14a849f4c68ff24a528abc58051a6d288892bd2fc343c3");
  const patch = readFileSync(patchURL);
  assert.equal(digest(patch), "15a8bc36992547c4e74f19640c11d48b47317c2c3f77f2e279bb05ae928e01f5");
  const changes = parsePatch(patch.toString("utf8"));
  assert.equal(changes.length, 1);
  const [change] = changes;
  assert.deepEqual([change.oldFileName, change.newFileName, change.hunks.length], ["a/" + testFile, "b/" + testFile, 1]);
  const text = applyPatch(original.toString("utf8"), change, { fuzzFactor: 0 });
  assert.equal(typeof text, "string", "The checked-in patch must apply to the pinned source");
  const bytes = Buffer.from(text);
  assert.equal(digest(bytes), "ed9d6a3611f507ca6b497c76dd33b6db2c35ee7b6916f27c93af8c08afcf2e2f");
  return bytes;
}

registerHooks({
  load(url, context, nextLoad) {
    if (url !== testURL.href) return nextLoad(url, context);
    return { format: "module-typescript", source: projectedCensus(readFileSync(testURL)), shortCircuit: true };
  },
});
