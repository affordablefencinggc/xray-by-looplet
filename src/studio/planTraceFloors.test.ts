import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { MAX_FLOORS, nextFloorName, offerText, sheetsToStack, stackedText } from "./planTraceFloors.ts";

const sheets = [{ page: 2, wallRuns: 9 }, { page: 6, wallRuns: 25 }, { page: 8, wallRuns: 1 }, { page: 9, wallRuns: 14 }];

test("the sheets offered are the other plan sheets, none already a floor, and none once the building is full", () => {
  assert.deepEqual(sheetsToStack(sheets, 6, undefined).map((s) => s.page), [2, 8, 9]);
  assert.deepEqual(sheetsToStack(sheets, 6, [6, 9]).map((s) => s.page), [2, 8]);
  assert.deepEqual(sheetsToStack([...sheets, { page: 10, wallRuns: 7 }], 6, [6, 9, 2, 8]), [], `${MAX_FLOORS} floors is the most, however many other plan sheets there are`);
  assert.deepEqual(sheetsToStack(undefined, 6, undefined), []);
  assert.deepEqual(sheetsToStack([{ page: 6, wallRuns: 25 }], 6, undefined), [], "a drawing with one plan sheet offers nothing");
});

test("the words name the floor each sheet would be, and the walls it read", () => {
  assert.equal(nextFloorName(undefined), "first floor");
  assert.equal(nextFloorName([6]), "first floor");
  assert.equal(nextFloorName([6, 9]), "second floor");
  assert.equal(nextFloorName([6, 9, 2]), "third floor");
  assert.equal(offerText({ page: 9, wallRuns: 14 }), "Page 9 also reads as a plan (14 walls).");
  assert.equal(offerText({ page: 8, wallRuns: 1 }), "Page 8 also reads as a plan (1 wall).");
  assert.equal(stackedText([6, 9]), "Floors, ground first: page 6 (ground floor), page 9 (first floor).");
});

test("the viewer offers the stacking, says which floors are on screen, and says why a stacking was refused", () => {
  const source = readFileSync(new URL("./LiveWireframeViewer.tsx", import.meta.url), "utf8");
  assert.match(source, /data-testid="live-trace-floors"/);
  assert.match(source, /data-testid="live-trace-unstack"/);
  assert.match(source, /data-testid="live-trace-stack-refused"/);
  assert.match(source, /sheetsToStack\(planSheets, trace\.selection\.page, floors\)/, "only sheets that read as plans, and are not floors yet, are offered");
  assert.match(source, /wallThicknessMm,\s+floors,\s+\)\);/, "the floors are sent with the request");
});
