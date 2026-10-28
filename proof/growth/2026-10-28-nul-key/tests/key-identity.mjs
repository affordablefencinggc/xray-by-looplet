// The marker group key before and after the NUL fix. The old source built the key with a template that had a raw NUL byte between the two placeholders. This script reads
// that line from the commit before the fix, evaluates its template for a spread of sheets and item ids, and compares the result, character for character and byte for byte,
// with markerGroupKey from the fixed source. The value of the key must not change: it decides which markers are compared for duplicates.
//
// Usage (from the repository root): node --experimental-strip-types proof/growth/2026-10-28-nul-key/tests/key-identity.mjs [base-commit] [out.json]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const base = process.argv[2] ?? "3847b027";
const oldSource = execFileSync("git", ["show", `${base}:src/studio/takeoffItems.ts`], { cwd: root, maxBuffer: 64 * 1024 * 1024 }).toString("utf8");

// The lines that build a sheet-and-item key in the old source: const key = `${measurement.sheet}<separator>${measurement.itemId}`;
// There are two. One joins with a NUL byte (the marker group key, the one this fix is about); the other, in the line-overlap grouping, joins with a space and is not touched.
const keyLines = oldSource.split("\n").filter((line) => /^\s*const key = `\$\{measurement\.sheet\}.*\$\{measurement\.itemId\}`;\s*$/.test(line));
const templateOf = (line) => line.slice(line.indexOf("`") + 1, line.lastIndexOf("`"));
const separatorOf = (template) => template.slice("${measurement.sheet}".length, template.length - "${measurement.itemId}".length);
assert.equal(keyLines.length, 2, `expected two sheet-and-item key lines in ${base}:src/studio/takeoffItems.ts, found ${keyLines.length}`);
const nulLines = keyLines.filter((line) => separatorOf(templateOf(line)) === String.fromCharCode(0));
assert.equal(nulLines.length, 1, `expected exactly one key line joined by a NUL byte, found ${nulLines.length}`);
assert.equal(keyLines.filter((line) => separatorOf(templateOf(line)) === " ").length, 1, "the other key line is joined by a space");
const template = templateOf(nulLines[0]);
const separator = separatorOf(template);
assert.equal(separator.length, 1, "the old template has exactly one character between the two placeholders");
assert.equal(separator.charCodeAt(0), 0, "and in the old source that character is the code point 0 (a raw NUL byte)");
const oldKey = new Function("measurement", "return `" + template + "`");

const { markerGroupKey } = await import(pathToFileURL(path.join(root, "src/studio/takeoffItems.ts")).href);
assert.equal(typeof markerGroupKey, "function", "the fixed source exports markerGroupKey");

const sheets = [0, 1, 2, 9, 10, 12, 99, 1000, 123456];
const ids = [
  "a", "item-1", "2x", "", "with space", "0", "00", "a:b", "x".repeat(120),
  "caf" + String.fromCharCode(233), "tab" + String.fromCharCode(9) + "id", "line" + String.fromCharCode(10) + "id", "nul" + String.fromCharCode(0) + "id",
];
let compared = 0;
for (const sheet of sheets) {
  for (const itemId of ids) {
    const before = oldKey({ sheet, itemId }), after = markerGroupKey(sheet, itemId);
    assert.equal(after, before, `sheet ${sheet}, item ${JSON.stringify(itemId)}: the key changed`);
    assert.ok(Buffer.from(after, "utf8").equals(Buffer.from(before, "utf8")), "the bytes differ");
    compared++;
  }
}
const sample = markerGroupKey(3, "item-1");
const summary = {
  baseCommit: base,
  oldSeparatorCodePoint: separator.charCodeAt(0),
  newSeparatorCodePoint: sample.charCodeAt(1),
  pairsCompared: compared,
  sampleKeyCodePoints: [...sample].map((ch) => ch.charCodeAt(0)),
  identical: true,
};
console.log(`${base} -> fixed: ${compared} sheet and item pairs give the identical key (separator code point ${summary.oldSeparatorCodePoint} before, ${summary.newSeparatorCodePoint} after).`);
if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(summary, null, 2) + "\n");
