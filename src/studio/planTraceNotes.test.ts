import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { angledWallsNote, dimensionCheckNote, glazingWindowsNote, openingsNote, openingsText, planTraceReadNotes, sheetsNotReadAdvice, sheetsNotReadText, thinnedOutlineNote } from "./planTraceNotes.ts";
import { openingTagHighlight, openingTagLabel, openingTagRows } from "./openingTagReadoutModel.ts";
import type { SourceBuilding } from "./sourceBuilding.ts";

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

test("the sheets left out for want of a scale are counted in words, and an older result or a fully read set says nothing", () => {
  assert.equal(sheetsNotReadText({ sheets: 14, withoutScale: 4 }), "4 of the 14 sheets have no verified scale and were not read");
  assert.equal(sheetsNotReadText({ sheets: 3, withoutScale: 1 }), "1 of the 3 sheets has no verified scale and was not read");
  assert.equal(sheetsNotReadText({ sheets: 5, withoutScale: 0 }), null);
  assert.equal(sheetsNotReadText({}), null);
});

test("sheets that have a scale but were not checked, because the set was too big to read in one go, are counted with the others", () => {
  assert.equal(sheetsNotReadText({ sheets: 14, withoutScale: 4, notChecked: 3 }), "4 of the 14 sheets have no verified scale and were not read, and 3 more sheets that have a scale were not checked because the set was too big to read in one go");
  assert.equal(sheetsNotReadText({ sheets: 14, withoutScale: 0, notChecked: 1 }), "1 more sheet that has a scale was not checked because the set was too big to read in one go");
  assert.equal(sheetsNotReadText({ sheets: 14, withoutScale: 0, notChecked: 0 }), null);
  assert.equal(sheetsNotReadAdvice({ withoutScale: 4 }), "If one of them is another floor, set its scale in Takeoff and regenerate.");
  assert.equal(sheetsNotReadAdvice({ withoutScale: 0, notChecked: 3 }), "If one of them is the plan you want, choose its page in Source page.");
  assert.equal(sheetsNotReadAdvice({ withoutScale: 2, notChecked: 3 }), "If one of them is another floor or the plan you want, set its scale in Takeoff or choose its page in Source page, and regenerate.");
});

test("a plan drawn tilted on the sheet says so, with the angle rounded, and a square one says nothing", () => {
  assert.equal(planTraceReadNotes(summary({ readMode: "poche", tiltDeg: 33.04 }))[0], "This plan is drawn about 33 degrees off square on the sheet. It was turned back to square to be read, so the model is shown square; the source links still point at the tilted drawing on the sheet.");
  assert.match(planTraceReadNotes(summary({ tiltDeg: -20.4 }))[0], /about 20 degrees off square/);
  assert.deepEqual(planTraceReadNotes(summary({ readMode: "poche" })), []);
});

test("walls read at another angle are counted with their angles in words, singular and plural, after the tilt note", () => {
  assert.equal(angledWallsNote(4, [30]), "4 walls drawn about 30 degrees off the rest of the plan were read by turning the sheet back by that angle. They are shown at their angle, with no roof over them, and are not framed. The openings in them are not read.");
  assert.equal(angledWallsNote(1, [-20.4]), "1 wall drawn about 20 degrees off the rest of the plan was read by turning the sheet back by that angle. It is shown at its angle, with no roof over it, and is not framed. The openings in it are not read.");
  assert.match(angledWallsNote(8, [30, -20]), /^8 walls drawn about 30 and 20 degrees off/);
  assert.deepEqual(planTraceReadNotes(summary({ readMode: "poche", angledWalls: 4, angles: [30] })), [angledWallsNote(4, [30])]);
  assert.equal(planTraceReadNotes(summary({ readMode: "poche", tiltDeg: 20, angledWalls: 2, angles: [10] })).length, 2);
  assert.deepEqual(planTraceReadNotes(summary({ readMode: "poche" })), [], "a plan with none says nothing");
});

test("an outline that was thinned to fit says how many shapes were left out, how far the longest of them reaches, and what is drawn", () => {
  assert.equal(thinnedOutlineNote({ pathsKept: 38248, pathsDropped: 22760, largestDroppedPt: 0.6 }),
    "This sheet has 61,008 drawing shapes, more than one answer can carry, so the 22,760 shortest are left out: none of them reaches further than 0.6 points on the page (text outlines, hatching and small symbols go first). The 38,248 longest are drawn.");
  assert.match(thinnedOutlineNote({ pathsKept: 5000, pathsDropped: 1, largestDroppedPt: 12.34567 }), /^This sheet has 5,001 drawing shapes, more than one answer can carry, so the 1 shortest is left out: it does not reach further than 12\.3 points on the page/);
  const source = readFileSync(new URL("./LiveWireframeViewer.tsx", import.meta.url), "utf8");
  assert.match(source, /data-testid="live-outline-thinned"/, "the view says it above the outline");
  assert.match(source, /thinnedOutlineNote\(drawingPage\.thinned\)/);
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

test("a sheet with window and door tags says how many openings the tags sized and which tags found no opening", () => {
  const tagged = { openings: 13, doors: 3, windows: 8, unclassifiedOpenings: 2 };
  assert.equal(openingsText(summary(tagged)), "13 openings (3 doors, 8 windows, 2 not classified)", "windows count the tagged ones, not only the rule-confirmed");
  assert.equal(openingsNote(summary({ ...tagged, openingTags: { found: 13, matched: 11, unmatchedWindows: 0, unmatchedDoors: 2, doorHeadMm: 2040 } })),
    "Openings: 13 (3 doors, 8 windows, 2 not classified). 11 of the 13 window and door tags on the sheet sit at an opening and give it its size. 2 tags sit away from every opening found, so 2 doors are missing from this model. Without a tag, a door has a swing arc drawn on it, a window has paired interior lines confirming it, and a bare gap is not guessed.");
  assert.match(openingsNote(summary({ ...tagged, openingTags: { found: 4, matched: 3, unmatchedWindows: 1, unmatchedDoors: 0, doorHeadMm: null } }))!, /1 tag sits away from every opening found, so 1 window is missing from this model\./);
  assert.match(openingsNote(summary({ ...tagged, openingTags: { found: 5, matched: 3, unmatchedWindows: 1, unmatchedDoors: 1, doorHeadMm: 2040 } }))!, /2 tags sit away from every opening found, so 1 window and 1 door are missing from this model\./);
  assert.doesNotMatch(openingsNote(summary({ ...tagged, openingTags: { found: 3, matched: 3, unmatchedWindows: 0, unmatchedDoors: 0, doorHeadMm: 2040 } }))!, /away from every opening/);
  assert.match(openingsNote(summary({ ...tagged, openingTags: { found: 13, matched: 12, recovered: 1, unmatchedWindows: 0, unmatchedDoors: 1, doorHeadMm: 2040 } }))!,
    /12 of the 13 window and door tags on the sheet sit at an opening and give it its size\. 1 of those openings was found only because a tag pointed to it: a wall piece beside it was too short for the usual reading\. 1 tag sits away/);
  assert.match(openingsNote(summary({ ...tagged, openingTags: { found: 13, matched: 12, recovered: 2, unmatchedWindows: 0, unmatchedDoors: 1, doorHeadMm: 2040 } }))!, /2 of those openings were found only because a tag pointed to them: a wall piece beside them was too short/);
  assert.doesNotMatch(openingsNote(summary({ ...tagged, openingTags: { found: 3, matched: 3, recovered: 0, unmatchedWindows: 0, unmatchedDoors: 0, doorHeadMm: 2040 } }))!, /found only because/);
  const corner = openingsNote(summary({ ...tagged, openingTags: { found: 13, matched: 13, recovered: 2, atWall: 1, unmatchedWindows: 0, unmatchedDoors: 0, doorHeadMm: 2040 } }))!;
  assert.match(corner, /13 of the 13 window and door tags on the sheet sit at an opening and give it its size\. 1 of those openings was found only because a tag pointed to it: a wall piece beside it was too short for the usual reading\. 1 of those openings stands against the side of a wall that crosses its line, with wall on one side only along it: found only because a tag pointed to it\./);
  const onlyCorners = openingsNote(summary({ ...tagged, openingTags: { found: 4, matched: 4, recovered: 2, atWall: 2, unmatchedWindows: 0, unmatchedDoors: 0, doorHeadMm: 2040 } }))!;
  assert.match(onlyCorners, /2 of those openings stand against the side of a wall that crosses their line, with wall on one side only along them: found only because a tag pointed to them\./);
  assert.doesNotMatch(onlyCorners, /too short for the usual reading/, "none was a short piece, so the short-piece sentence is not said");
  assert.match(openingsNote(summary({ ...tagged, openingTags: { found: 0, matched: 0, unmatchedWindows: 0, unmatchedDoors: 0, doorHeadMm: null } }))!, /^Openings: 13 \(3 doors, 8 windows, 2 not classified\)\. A door has a swing arc drawn on it; a window has paired/, "no tags on the sheet: the usual line");
});

test("a sheet whose marks are sized by an opening schedule says so, and says plainly when no opening was found for them", () => {
  const sized = { openings: 3, doors: 1, windows: 2, unclassifiedOpenings: 0 };
  assert.equal(openingsNote(summary({ ...sized, openingTags: { found: 3, matched: 3, fromSchedule: 3, unmatchedWindows: 0, unmatchedDoors: 0, doorHeadMm: 2040 } })),
    "Openings: 3 (1 door, 2 windows, 0 not classified). 3 of the 3 opening marks on the plan sit at an opening and take their size from the sheet's opening schedule. Without a mark and its schedule row, a door has a swing arc drawn on it, a window has paired interior lines confirming it, and a bare gap is not guessed.");
  assert.match(openingsNote(summary({ ...sized, openingTags: { found: 4, matched: 3, fromSchedule: 4, unmatchedWindows: 0, unmatchedDoors: 1, doorHeadMm: 2040 } }))!, /1 mark sits away from every opening found, so 1 door is missing from this model\./);
  assert.match(openingsNote(summary({ ...sized, openingTags: { found: 4, matched: 2, recovered: 1, fromSchedule: 4, unmatchedWindows: 0, unmatchedDoors: 2, doorHeadMm: null } }))!, /found only because a mark pointed to it/);
  const none = openingsNote(summary({ openings: 0, doors: 0, windows: 0, unclassifiedOpenings: 0, openingTags: { found: 4, matched: 0, fromSchedule: 4, unmatchedWindows: 0, unmatchedDoors: 4, doorHeadMm: 2040 } }))!;
  assert.equal(none, "Openings: 0 (0 doors, 0 windows, 0 not classified). The sheet marks 4 openings on the plan and lists them in an opening schedule, but no opening was found in the walls, so 4 doors are missing from this model. A mark gives a size, not a position, so none was placed.");
  assert.doesNotMatch(none, /window and door tags/, "a scheduled sheet never claims printed tags");
  assert.match(openingsNote(summary({ ...sized, openingTags: { found: 3, matched: 3, unmatchedWindows: 0, unmatchedDoors: 0, doorHeadMm: 2040 } }))!, /window and door tags on the sheet sit at an opening/, "printed tags read exactly as before");
});

test("a sheet whose tags are the drawing office's shorthand says how they read, that overhead doors set no head, and that no opening was made from a tag", () => {
  const sized = { openings: 3, doors: 2, windows: 1, unclassifiedOpenings: 0 };
  assert.equal(openingsNote(summary({ ...sized, openingTags: { found: 4, matched: 3, shorthand: 4, unmatchedWindows: 0, unmatchedDoors: 1, doorHeadMm: null } })),
    "Openings: 3 (2 doors, 1 window, 0 not classified). 3 of the 4 window and door tags on the sheet sit at an opening and give it its size. They are the sheet's shorthand: height and width in decimetres, then a type (21-24SD is 2100 high and 2400 wide). A roller, sectional or panelift door sets no head for the other openings, and no opening is made from a tag. 1 tag sits away from every opening found, so 1 door is missing from this model. Without a tag, a door has a swing arc drawn on it, a window has paired interior lines confirming it, and a bare gap is not guessed.");
  assert.doesNotMatch(openingsNote(summary({ ...sized, openingTags: { found: 3, matched: 3, unmatchedWindows: 0, unmatchedDoors: 0, doorHeadMm: 2040 } }))!, /shorthand/, "printed tags read exactly as before");
  assert.doesNotMatch(openingsNote(summary({ ...sized, openingTags: { found: 3, matched: 3, fromSchedule: 3, unmatchedWindows: 0, unmatchedDoors: 0, doorHeadMm: 2040 } }))!, /shorthand/, "so do a schedule's marks");
  assert.match(openingsNote(summary({ ...sized, glazingWindows: 1, openingTags: { found: 1, matched: 1, shorthand: 1, unmatchedWindows: 0, unmatchedDoors: 0, doorHeadMm: null } }))!, /^Openings: 3 \(2 doors, 1 window, 0 not classified\)\. 1 of the windows was read only because.* 1 of the 1 window and door tags on the sheet sit at an opening and give it its size\. They are the sheet's shorthand/, "the glazing sentence stays first");
});

test("a tag beside an opening of another width is not called missing: both readings are said, and only tags away from every opening are missing", () => {
  const sized = { openings: 15, doors: 3, windows: 5, unclassifiedOpenings: 7 };
  const note = openingsNote(summary({ ...sized, openingTags: { found: 3, matched: 0, shorthand: 3, unmatchedWindows: 0, unmatchedDoors: 3, besideDoors: 2, doorHeadMm: null } }))!;
  assert.match(note, / 1 tag sits away from every opening found, so 1 door is missing from this model\. 2 tags stand within 1\.5 m of an opening found but state another width, so they size nothing: either that opening is theirs, measured differently, or their own are missing from this model\./);
  const one = openingsNote(summary({ ...sized, openingTags: { found: 1, matched: 0, unmatchedWindows: 1, unmatchedDoors: 0, besideWindows: 1, doorHeadMm: null } }))!;
  assert.match(one, / 1 tag stands within 1\.5 m of an opening found but states another width, so it sizes nothing: either that opening is its, measured differently, or its own is missing from this model\./);
  assert.doesNotMatch(one, /sits away from every opening/);
  assert.match(openingsNote(summary({ ...sized, openingTags: { found: 4, matched: 3, unmatchedWindows: 1, unmatchedDoors: 0, doorHeadMm: null } }))!, /1 tag sits away from every opening found, so 1 window is missing from this model\./, "with no count beside, every unmatched tag is missing, as before");
});

test("windows read only from their drawn glazing are said so, with the warning that a sliding glass door looks the same, and a sheet without any says nothing new", () => {
  assert.equal(glazingWindowsNote(0), "");
  const plain = { openings: 11, doors: 3, windows: 0, unclassifiedOpenings: 8 };
  assert.equal(openingsNote(summary(plain)), "Openings: 11 (3 doors, 0 windows, 8 not classified). A door has a swing arc drawn on it; a window has paired interior lines confirming it; a bare gap is not guessed.", "a sheet with none reads exactly as before");
  const five = { openings: 11, doors: 3, windows: 5, unclassifiedOpenings: 3, glazingWindows: 5 };
  assert.equal(openingsText(summary(five)), "11 openings (3 doors, 5 windows, 3 not classified)", "they are counted as windows like any other");
  assert.equal(openingsNote(summary(five)),
    "Openings: 11 (3 doors, 5 windows, 3 not classified). 5 of the windows were read only because several separate lines are drawn across each gap between their jambs, the way a window frame and its glass are drawn; no tag sized them. A sliding glass door drawn the same way would look the same, so check them against the plan. A door has a swing arc drawn on it; a window has paired interior lines confirming it; a bare gap is not guessed.");
  const one = openingsNote(summary({ ...five, windows: 1, glazingWindows: 1 }))!;
  assert.match(one, /1 of the windows was read only because several separate lines are drawn across its gap between its jambs.*no tag sized it\. A sliding glass door drawn the same way would look the same, so check it against the plan\./);
  const tagged = openingsNote(summary({ ...five, glazingWindows: 2, openingTags: { found: 3, matched: 3, unmatchedWindows: 0, unmatchedDoors: 0, doorHeadMm: 2040 } }))!;
  assert.match(tagged, /^Openings: 11 \(3 doors, 5 windows, 3 not classified\)\. 2 of the windows were read only because.* 3 of the 3 window and door tags on the sheet sit at an opening and give it its size\./, "the glazing windows are said before the tags' sentence, and the tags' own sentences are unchanged");
});

test("the viewer shows these notes and the classified opening count in the view itself", () => {
  const source = readFileSync(new URL("./LiveWireframeViewer.tsx", import.meta.url), "utf8");
  assert.match(source, /planTraceReadNotes\(trace\.scene\.summary\)/);
  assert.match(source, /data-testid="live-trace-read-notes"/);
  assert.match(source, /data-testid="live-trace-openings"/);
  assert.equal((source.match(/openingsText\(trace\.scene\.summary\)/g) ?? []).length, 2, "both status lines use the classified count");
  assert.match(source, /sheetsNotReadText\(trace\.selection\)/, "the status line says how many sheets were not read");
  assert.match(source, /noModelStatusLine\(traceError, !\(drawingPage && drawingPage\.pathCount === 0\) && outlineError === null\)/, "the 2D source lines are promised only while they have not failed to generate");
  assert.match(source, /The 2D source lines could not be generated either:/, "a refusal with no model is not told the interactive model is ready");
  assert.match(source, /sheetsNotReadAdvice\(trace\.selection\)/, "and what to do about them, which depends on why they were not read");
  assert.match(source, /data-testid="live-trace-sheets-not-read"/, "the same is said at the top of the model, not only in the status line under it");
});

test("once the model is on screen the reading's notes sit under it, and above it only while no model is shown", () => {
  const source = readFileSync(new URL("./LiveWireframeViewer.tsx", import.meta.url), "utf8");
  const model = source.indexOf('<div className="live-wireframe-model">');
  assert.ok(model > 0, "the model block exists");
  assert.match(source, /\{!modelShown && traceNotes\}/, "above the canvas the notes are drawn only while no model is shown");
  assert.match(source, /\{!modelShown && framingProgress\}/, "so is the framing progress line");
  assert.match(source.slice(model), /\{statusLine\}[\s\S]*\{framingInfo\}[\s\S]*\{framingProgress\}[\s\S]*\{traceNotes\}/, "under the model: the summary, the framing message, the progress line, then the notes");
  for (const id of ["live-trace-openings", "live-trace-dimension-check", "live-trace-sheets-not-read", "live-trace-floors", "live-trace-read-notes"]) {
    const found = source.match(new RegExp(`data-testid="${id}"`, "g")) ?? [];
    assert.equal(found.length, 1, `${id} is written once, inside traceNotes, so it cannot be left above the model by one of two copies`);
    assert.ok(source.indexOf(`data-testid="${id}"`) < model && source.indexOf(`data-testid="${id}"`) > source.indexOf("const traceNotes"), `${id} belongs to traceNotes`);
  }
});


const width = { axis: "width", modelMm: 22579, sheetMm: 22580, text: "22580" };
const depth = { axis: "depth", modelMm: 15523, sheetMm: 15520, text: "15,520" };

test("the sheet's own dimensions agreeing with the model on both directions are said in words with both figures", () => {
  const note = dimensionCheckNote(summary({ dimensionCheck: { page: 1, checked: 6, agree: [width, depth] } }));
  assert.equal(note, "The sheet's own dimensions agree with the model: it is 22.58 m wide (the sheet prints 22580) and 15.52 m deep (the sheet prints 15,520). That confirms the drawing scale across the sheet and down it. Heights are not checked.");
});

test("agreement in one direction only supports the scale there and does not call the other direction wrong", () => {
  assert.equal(dimensionCheckNote(summary({ dimensionCheck: { page: 1, checked: 3, agree: [width] } })),
    "The sheet's own dimensions agree with the model's width: it is 22.58 m wide (the sheet prints 22580). That supports the drawing scale in that direction. No printed dimension matched its depth, which does not by itself mean the depth is wrong. Heights are not checked.");
  assert.match(dimensionCheckNote(summary({ dimensionCheck: { page: 1, checked: 3, agree: [depth] } }))!, /agree with the model's depth.*15\.52 m deep.*matched its width, which does not by itself mean the width is wrong/);
});

test("a sheet with no dimension strings, or none that agree, says nothing", () => {
  assert.equal(dimensionCheckNote(summary({})), null);
  assert.equal(dimensionCheckNote(summary({ dimensionCheck: { page: 1, checked: 4, agree: [] } })), null);
});

test("the view shows the dimension line under the openings line and only when there is one", () => {
  const viewer = readFileSync(new URL("./LiveWireframeViewer.tsx", import.meta.url), "utf8");
  assert.match(viewer, /data-testid="live-trace-dimension-check"/);
  assert.ok(viewer.indexOf('data-testid="live-trace-openings"') < viewer.indexOf('data-testid="live-trace-dimension-check"'));
  assert.match(viewer, /\{trace && dimensionCheckNote\(trace\.scene\.summary\) && \(/);
});

// ---- The tags a sheet prints, each beside the opening it sized (openingTagReadoutModel.ts). A synthetic shed page in the forms Ruffles page 20 prints: "12-30asw" and
// "30-30roller door" (read from turned text as "30-30rollerdoor"). Only the fields the readout reads are filled in.
const ref = (page: number, region: [number, number, number, number], extra: Record<string, unknown> = {}) => ({ page, region, evidenceState: "inferred", note: "n", ...extra });
const opening = (id: string, info: Record<string, unknown>, refs: unknown[]) => ({ id, category: "opening", label: id, positions: [], indices: [], material: "opening", sourceRefs: refs, evidenceState: "inferred", opening: info });
const tagScene = {
  summary: { wallHeightM: 2.7 },
  objects: [
    { id: "wall-h-1", category: "wall", sourceRefs: [ref(2, [0, 0, 10, 10])] },
    opening("opening-1", { kind: "window", source: "tag", widthMm: 2997.2, headMm: 2100, sillMm: 900, statedWidthMm: 3000, statedHeightMm: 1200, tag: "12-30asw", tagForm: "shorthand", tagCode: "ASW", tagType: "sliding window" },
      [ref(2, [384.7, 241.0, 475.6, 249.5]), ref(2, [413.7, 233.2, 447.4, 245.1], { evidenceState: "dimensioned", dimension: { value: 3000, unit: "mm", text: "12-30asw" } })]),
    opening("opening-2", { kind: "door", source: "arc", widthMm: 899.6, headMm: 2100, sillMm: 0 }, [ref(2, [516.7, 241.0, 548.2, 249.5])]),
    opening("opening-3", { kind: "door", source: "tag", widthMm: 2999.3, headMm: 2600, sillMm: 0, statedWidthMm: 3000, statedHeightMm: 3000, tag: "30-30rollerdoor", tagForm: "shorthand", tagCode: "ROLLER DOOR", tagType: "roller door" },
      [ref(2, [559.2, 270.2, 567.7, 361.2]), ref(2, [570.0, 300.0, 580.0, 340.0], { evidenceState: "dimensioned", dimension: { value: 3000, unit: "mm", text: "30-30rollerdoor" } })]),
    opening("opening-4", { kind: "unclassified", source: "none", widthMm: 1000, headMm: 2100, sillMm: 0 }, [ref(2, [600, 241, 628, 249])]),
    { id: "window-1", category: "window", sourceRefs: [ref(2, [384.7, 241.0, 475.6, 249.5])] },
  ],
} as unknown as SourceBuilding;

test("each opening a tag sized is listed with the tag as printed, what it states and how its code was read, and how the opening is drawn; nothing else is listed", () => {
  const rows = openingTagRows(tagScene);
  assert.deepEqual(rows.map((row) => [row.id, row.kind, row.tag, row.page]), [["opening-1", "window", "12-30asw", 2], ["opening-3", "door", "30-30rollerdoor", 2]]);
  assert.equal(rows[0]!.stated, "a window, 3000 mm wide and 1200 mm high as stated (the sheet's shorthand: height and width in decimetres, then a code); its code ASW usually means a sliding window, and the sheet prints no legend.");
  assert.equal(rows[0]!.drawn, "The opening measures 2997 mm. Drawn with its head at 2100 mm and its sill at 900 mm.");
  assert.equal(rows[1]!.stated, "a door, 3000 mm wide and 3000 mm high as stated (the sheet's shorthand: height and width in decimetres, then a code); its code ROLLER DOOR usually means a roller door, and the sheet prints no legend.");
  // A roller door taller than the walls the model assumes is drawn under their top, and the row says so instead of calling 2600 mm its height.
  assert.equal(rows[1]!.drawn, "The opening measures 2999 mm. Drawn 2600 mm high: the stated 3000 mm is taller than the walls, which are drawn 2700 mm high (an assumption, not read from the sheet).");
  assert.deepEqual(rows[0]!.printedAt, [413.7, 233.2, 447.4, 245.1]);
});

test("a printed size tag, a schedule mark and a door with no stated height read in their own words", () => {
  const one = (info: Record<string, unknown>) => openingTagRows({ summary: { wallHeightM: 2.7 }, objects: [opening("opening-1", { source: "tag", widthMm: 1508, headMm: 2100, sillMm: 0, ...info }, [ref(1, [0, 0, 40, 8])])] } as unknown as SourceBuilding)[0]!;
  assert.equal(one({ kind: "window", sillMm: 900, statedWidthMm: 1510, statedHeightMm: 1200, tag: "1200H -1510W ASW", tagForm: "printed", tagCode: "ASW" }).stated, "a window, 1510 mm wide and 1200 mm high as stated (code ASW).");
  assert.equal(one({ kind: "door", statedWidthMm: 820, statedHeightMm: 2040, tag: "D1", tagForm: "schedule", tagCode: "D1" }).stated, "a door: the sheet's opening schedule lists this mark as 820 mm wide and 2040 mm high.");
  const csd = one({ kind: "door", statedWidthMm: 870, tag: "870 CSD", tagForm: "shorthand", tagCode: "CSD", tagType: "cavity sliding door" });
  assert.equal(csd.stated, "a door, 870 mm wide as stated, no height stated (the sheet's shorthand: a width in millimetres, then a code); its code CSD usually means a cavity sliding door, and the sheet prints no legend.");
  assert.equal(csd.drawn, "The opening measures 1508 mm. Drawn 2100 mm high; the tag states no height.");
  assert.equal(one({ kind: "window", sillMm: 0, statedWidthMm: 1510, statedHeightMm: 2100, tag: "2100H -1510W ASW", tagForm: "printed", tagCode: "ASW" }).drawn, "The opening measures 1508 mm. Drawn from the floor to its head at 2100 mm.");
});

test("Show on plan marks the tagged opening on its sheet, and the 2D outline writes the tag where the sheet prints it with a line to its opening", () => {
  const [window, door] = openingTagRows(tagScene);
  assert.deepEqual(openingTagHighlight(window!), { page: 2, region: [384.7, 241.0, 475.6, 249.5], label: 'the opening tagged "12-30asw"' });
  assert.equal(openingTagHighlight({ ...window!, opening: [10, 10, 5, 5] }), null, "a region with no area is not offered");
  const round = (values: readonly number[]) => values.map((v) => Math.round(v * 100) / 100);
  // An A3 sheet (1191 points wide): text 1191 / 80 = 14.89 points, kept 0.3 of that (4.47) clear of what it labels.
  const label = openingTagLabel(window!, 1191);
  assert.equal(Math.round(label.size * 100) / 100, 14.89);
  // The window's gap is in a horizontal wall and the sheet prints its tag above it (the printed box overlaps the gap): the tag goes above both, starting where it is
  // printed, so neither the opening nor its highlight covers it.
  assert.deepEqual([label.x, Math.round(label.y * 100) / 100, label.anchor], [413.7, 228.73, "start"]);
  assert.ok(label.y < 233.2 && label.y < 241.0, "clear above the printed box and the opening");
  // The line leaves the tag's lower edge above the opening's centre and runs down to it.
  assert.deepEqual(round(label.line), [430.15, 230.97, 430.15, 245.25]);
  // The roller door's gap is in a vertical wall and its tag is printed to the right: the tag goes to the right of the gap, level with where it is printed.
  const doorLabel = openingTagLabel(door!, 1191);
  assert.deepEqual([Math.round(doorLabel.x * 100) / 100, Math.round(doorLabel.y * 100) / 100, doorLabel.anchor], [574.47, 325.21, "start"]);
  assert.deepEqual(round(doorLabel.line), [574.47, 320, 563.45, 315.7]);
  // Printed to the left of a vertical gap: the tag ends where the sheet prints it (556), less the clearance, left of the gap (559.2).
  const left = openingTagLabel({ ...door!, printedAt: [530, 300, 556, 340] }, 1191);
  assert.deepEqual([Math.round(left.x * 100) / 100, left.anchor], [551.53, "end"]);
  // A tag whose printed place is not known is written just above its opening.
  const above = openingTagLabel({ ...window!, printedAt: null }, 1191);
  assert.deepEqual([above.x, Math.round(above.y * 100) / 100], [384.7, 221.65]);
  // A small sheet keeps the text at least 7 points; a very large one at most 16.
  assert.equal(openingTagLabel(window!, 400).size, 7);
  assert.equal(openingTagLabel(window!, 3370).size, 16);
});

test("the live viewer lists the tags under the model, writes them on the 2D outline, and Show on plan goes to the outline with the opening marked", () => {
  const viewer = readFileSync(new URL("./LiveWireframeViewer.tsx", import.meta.url), "utf8");
  assert.match(viewer, /const tagRows = useMemo\(\(\) => \(trace \? openingTagRows\(trace\.scene\) : \[\]\), \[trace\]\);/);
  assert.match(viewer, /<OpeningTagReadout\s+rows=\{tagRows\}/);
  assert.match(viewer, /const target = openingTagHighlight\(row\);\s*if \(target\) \{ setPlanHighlight\(target\); setViewMode\("outlines"\); \}/);
  assert.match(viewer, /<OpeningTagPlanLabels rows=\{tagRows\} page=\{drawingPage\.page\} pageWidthPt=\{drawingPage\.widthPt\} \/>/);
});
