import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * I-13: a selection of several files in the assistant must be checked as a whole before the first file is stored, so one file the store would refuse saves none of them
 * (assertAssistantBatchStorable, tested in assistantImportCleanup.test.ts). attachImages in LiveAssistant.tsx runs in the browser, so this scope test pins the wiring in the source:
 * the module is imported, and the check is awaited inside attachImages after the count check and BEFORE the loop that stores each file.
 */
const source = readFileSync(new URL("../LiveAssistant.tsx", import.meta.url), "utf8");
const body = (() => {
  const start = source.indexOf("const attachImages = async (");
  assert.ok(start > 0, "attachImages is in LiveAssistant.tsx");
  const end = source.indexOf("const chooseImages", start);
  assert.ok(end > start, "attachImages ends before chooseImages");
  return source.slice(start, end);
})();

test("LiveAssistant.tsx imports the whole-selection check from the cleanup module", () => {
  assert.match(source, /import \{ assertAssistantBatchStorable \} from ['"]\.\/assistant\/assistantImportCleanup['"];/);
});

test("attachImages awaits the whole-selection check before the loop that stores each file", () => {
  const check = body.indexOf("await assertAssistantBatchStorable(Array.from(files));");
  const loop = body.indexOf("for (const file of Array.from(files)) {");
  const firstStore = body.indexOf("storeAssistantFile(");
  assert.ok(check > 0, "the check is awaited inside attachImages");
  assert.ok(loop > check, "the check comes before the loop");
  assert.ok(firstStore > check, "the check comes before the first storeAssistantFile call");
});

test("the check runs after the count check, so a selection of more than 20 files keeps its own sentence", () => {
  const count = body.indexOf("Choose up to 20 files per selection or message.");
  const check = body.indexOf("await assertAssistantBatchStorable(Array.from(files));");
  assert.ok(count > 0 && check > count, "the 20-file sentence is thrown first");
});
