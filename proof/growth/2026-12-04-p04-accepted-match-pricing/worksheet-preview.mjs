import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { applyPatch, parsePatch } from "diff";

const baseBlobs = new Map([
  ["src/studio/pricing/priceBooks.ts", "1bf68e1f086b163dcfe06cc3c2a86943d74df8c0"],
  ["src/studio/pricing/priceBookApply.ts", "c4460e89de736f4cdb33fd05ec33b3d7d6fc8d93"],
]);
const patches = parsePatch(readFileSync(new URL("chief-worksheet.patch", import.meta.url), "utf8"));
export const worksheetPatchPaths = [...baseBlobs.keys()];

export function patchWorksheetSource(path, text) {
  const source = text.replaceAll("\r\n", "\n");
  const blob = createHash("sha1").update("blob " + Buffer.byteLength(source) + "\0" + source).digest("hex");
  assert.equal(blob, baseBlobs.get(path), "The worksheet source changed. Review the proposed patch against the new file.");
  const patch = patches.find(entry => entry.newFileName === "b/" + path);
  assert.ok(patch, "Missing worksheet patch");
  const result = applyPatch(source, patch, { fuzzFactor: 0 });
  assert.equal(typeof result, "string", "The worksheet patch could not be replayed");
  return result;
}
