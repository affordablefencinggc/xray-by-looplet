import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { openingsNote, openingsText, planTraceReadNotes } from "./planTraceNotes.ts";

const summary = (extra: Record<string, unknown>) => ({ wallRuns: 8, openings: 3, roofFaces: 4, objects: 12, visibleNamedRooms: 0, method: "m", status: "automatic-approximate", ...extra }) as Parameters<typeof planTraceReadNotes>[0];

test("a model read the ordinary way has nothing to add", () => {
  assert.deepEqual(planTraceReadNotes(summary({ readMode: "poche" })), []);
  assert.deepEqual(planTraceReadNotes(summary({ readMode: "outline", excludedOutsideRegion: 0, excludedThickBands: 0 })), []);
  assert.deepEqual(planTraceReadNotes(summary({})), []);
});

test("tinted and thick walls are said in the view, with the figures the scene carries", () => {
  assert.match(planTraceReadNotes(summary({ readMode: "tinted" }))[0], /painted in a pale tint.*Check the model against the plan/);
  assert.match(planTraceReadNotes(summary({ readMode: "thick", thicknessMm: { min: 450, median: 450.1, max: 600.2 } }))[0], /thicker than 400 mm \(up to 600 mm\).*masonry or retaining/);
});

test("shapes that were left out are counted in words, singular and plural", () => {
  assert.deepEqual(planTraceReadNotes(summary({ readMode: "poche", excludedThickBands: 1 })), ["1 filled band thicker than 400 mm was not read as a wall. If the building has thicker walls, they are missing from this model."]);
  assert.match(planTraceReadNotes(summary({ excludedThickBands: 3 }))[0], /^3 filled bands thicker than 400 mm were not read as walls\./);
  assert.match(planTraceReadNotes(summary({ excludedOutsideRegion: 3 }))[0], /^3 wall-like bands outside the area the drawing occupies were not used/);
  assert.match(planTraceReadNotes(summary({ excludedOutsideRegion: 1 }))[0], /^1 wall-like band outside the area the drawing occupies was not used/);
  assert.equal(planTraceReadNotes(summary({ readMode: "tinted", excludedThickBands: 2, excludedOutsideRegion: 1 })).length, 3);
});

test("the opening count says how many are doors, windows and not classified", () => {
  assert.equal(openingsText(summary({ openings: 13, doors: 4, ruleConfirmedWindows: 3, unclassifiedOpenings: 6 })), "13 openings (4 doors, 3 windows, 6 not classified)");
  assert.equal(openingsText(summary({ openings: 3, doors: 1, ruleConfirmedWindows: 1, unclassifiedOpenings: 1 })), "3 openings (1 door, 1 window, 1 not classified)");
  assert.equal(openingsText(summary({ openings: 2, doors: 0, unclassifiedOpenings: 2 })), "2 openings (0 doors, 0 windows, 2 not classified)");
  assert.equal(openingsText(summary({ openings: 5 })), "5 openings", "an older scene has no classification: the plain count");
});

test("the line about the openings is shown with the model, and not for an older scene", () => {
  assert.equal(openingsNote(summary({ openings: 3, doors: 2, ruleConfirmedWindows: 0, unclassifiedOpenings: 1 })),
    "Openings: 3 (2 doors, 0 windows, 1 not classified). A door has a swing arc drawn on it; a window has paired interior lines confirming it; a bare gap is not guessed.");
  assert.equal(openingsNote(summary({ openings: 5 })), null);
});

test("the viewer shows these notes and the classified opening count in the view itself", () => {
  const source = readFileSync(new URL("./LiveWireframeViewer.tsx", import.meta.url), "utf8");
  assert.match(source, /planTraceReadNotes\(trace\.scene\.summary\)/);
  assert.match(source, /data-testid="live-trace-read-notes"/);
  assert.match(source, /data-testid="live-trace-openings"/);
  assert.equal((source.match(/openingsText\(trace\.scene\.summary\)/g) ?? []).length, 2, "both status lines use the classified count");
});
