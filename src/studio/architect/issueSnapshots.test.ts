import { test } from "node:test";
import assert from "node:assert/strict";
import { demonstration, removeEntity, revise, validateProject, type ArchitectProject, type Point } from "./model.ts";
import { authoredSheets } from "./authoredSheetSet.ts";
import { recordDrawingIssue } from "./issueHistory.ts";
import { reviewIssueSet } from "./issueSet.ts";
import { issuedDrawing } from "./issuedDrawing.ts";
import { compareDrawingRevisions } from "./revisionDelta.ts";
import { addPolyline, addSpline, movePolylinePoint, setSplineTolerance } from "./draftingCurves.ts";
import { addLayer, moveToLayer, removeLayer, renameLayer, setLayerLocked, setLayerVisible } from "./drawingLayers.ts";
import { primitives } from "./drawing.ts";
import { checkIssuedDrawings } from "../consistency.ts";

/**
 * An issued drawing set freezes the design (issueHistory.ts), and the revision delta and the re-created earlier issue read that frozen design back. C-01, C-02 and C-06 added polylines, splines and
 * a layer table to the design; these tests hold that an issue keeps them, that a re-created issue shows exactly what was issued (hidden layers still hidden), that the delta reports them and that the
 * issued-versus-model check misses nothing a sheet prints.
 */

const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const SQUARE: Point[] = [[500, -1100], [3500, -1100], [3500, -400], [500, -400]];
const OPEN: Point[] = [[500, -2000], [1500, -2200], [2500, -2000]];
const WAVE: Point[] = [[12000, 2500], [13000, 1700], [14300, 2900], [15700, 1800], [17100, 2800], [18500, 2000]];
const P1 = uid(11), P2 = uid(12), P3 = uid(13), S1 = uid(21), S2 = uid(22), S3 = uid(23), DRAFTING = uid(901), EXISTING = uid(902), FREE = uid(31);

/** One design that uses all three new things: a closed polyline P1 and an open one P2 on the shown layer Drafting, and a spline S1, a second spline S2 and Wall 2 on the hidden layer Existing. */
function withCurves(name: string) {
  let d = validateProject(demonstration(name));
  d.address = "Issued address";
  d.designRevision = "A";
  const level = d.levels[0].id, wall2 = d.walls[1].id;
  d = addLayer(d, "Drafting", () => DRAFTING).draft;
  d = addLayer(d, "Existing", () => EXISTING).draft;
  d = addPolyline(d, level, SQUARE, true, () => P1).draft;
  d = addPolyline(d, level, OPEN, false, () => P2).draft;
  d = addSpline(d, level, WAVE, 1, () => S1).draft;
  d = addSpline(d, level, WAVE.map(([x, y]) => [x, y + 1500] as Point), 1, () => S2).draft;
  d = moveToLayer(d, [P1, P2], DRAFTING);
  d = moveToLayer(d, [S1, S2, wall2], EXISTING);
  d = setLayerVisible(d, EXISTING, false);
  return { design: validateProject(d), level, wall2 };
}
const sheetOf = (p: ArchitectProject) => authoredSheets(p).activeId;
const issue = (p: ArchitectProject, id: string, at: string, purpose = "Tender") => recordDrawingIssue(p, reviewIssueSet(p, [sheetOf(p)], purpose), new Date(at), () => id);
const marksOf = (p: ArchitectProject, level: string) => new Set(primitives(p, level).map((m) => m.id).filter((id): id is string => Boolean(id)));
const itemsOf = (report: ReturnType<typeof compareDrawingRevisions>, category: string, status: string) => report.annotations.items.filter((i) => i.category === category && i.status === status);

test("an issue records the design's polylines, splines and layer table with the rest of its geometry, and the saved record reads back as it was recorded", () => {
  const { design } = withCurves("snapshot-carries");
  const polylines = structuredClone(design.polylines), splines = structuredClone(design.splines), layers = structuredClone(design.drawingLayers);
  const issued = issue(design, "issue-a", "2026-10-30T00:00:00Z");
  const snapshot = issued.issues![0].snapshot!;
  assert.deepEqual(snapshot.polylines, polylines);
  assert.deepEqual(snapshot.splines, splines);
  assert.deepEqual(snapshot.drawingLayers, layers);
  assert.equal(snapshot.drawingLayers!.find((l) => l.id === EXISTING)!.visible, false, "the layer was hidden when it was issued");
  const reread = validateProject(JSON.parse(JSON.stringify(issued)));
  assert.deepEqual(reread.issues![0].snapshot, snapshot);
  // The record holds copies: editing the design that was issued, or the issued design's own lists, later does not touch it.
  design.polylines![0].points[0][0] += 999;
  design.splines![0].controlPoints[0][0] += 999;
  design.drawingLayers![1].name = "Renamed";
  issued.polylines![0].points[0][0] += 777;
  issued.splines![0].controlPoints[0][0] += 777;
  assert.deepEqual(snapshot.polylines, polylines);
  assert.deepEqual(snapshot.splines, splines);
  assert.deepEqual(snapshot.drawingLayers, layers);
});

test("an issue made on a design with no polylines, splines or layer table stores none of the three keys, so a plain issue is exactly what it was", () => {
  const plain = validateProject(demonstration("snapshot-plain-curves"));
  plain.address = "Issued address";
  plain.designRevision = "A";
  const snapshot = issue(plain, "plain", "2026-10-30T00:00:00Z").issues![0].snapshot!;
  for (const key of ["polylines", "splines", "drawingLayers"]) assert.equal(key in snapshot, false, `${key}: nothing declared, nothing stored`);
  const empty = structuredClone(plain);
  empty.polylines = []; empty.splines = [];
  const again = issue(empty, "empty", "2026-10-30T00:00:00Z").issues![0].snapshot!;
  assert.equal("polylines" in again || "splines" in again, false, "empty lists are not stored either");
  const reread = validateProject(JSON.parse(JSON.stringify(issue(plain, "plain-2", "2026-10-30T00:00:00Z"))));
  assert.equal(issuedDrawing(reread.issues![0], sheetOf(plain)).polylines, undefined);
});

test("a re-created earlier issue shows exactly what was issued: its polyline and spline, and the objects of its hidden layer still hidden, whatever the live design has done since", () => {
  const { design, level, wall2 } = withCurves("recreate-issued");
  const issued = issue(design, "issue-a", "2026-10-30T00:00:00Z");
  // The live design moves on: the polyline's second corner moves, the spline is deleted and the hidden layer is shown.
  let live = revise(issued, movePolylinePoint(issued, P1, 1, [4000, -1100]));
  live = removeEntity(live, S1);
  live = revise(live, setLayerVisible(live, EXISTING, true));
  const reread = validateProject(JSON.parse(JSON.stringify(live)));
  const historic = issuedDrawing(reread.issues![0], sheetOf(design));
  assert.deepEqual(historic.polylines, design.polylines, "the polylines as issued, the moved corner back where it was");
  assert.deepEqual(historic.splines, design.splines, "the splines as issued, the deleted one back");
  assert.deepEqual(historic.drawingLayers, design.drawingLayers, "the layer table as issued: Existing hidden");
  const then = marksOf(historic, level), now = marksOf(reread, level);
  assert.ok(then.has(P1) && then.has(P2), "the issued sheet draws both polylines");
  assert.equal(then.has(S1), false, "and not the spline that was on the hidden layer");
  assert.equal(then.has(wall2), false, "nor Wall 2, which was on it");
  assert.equal(now.has(wall2), true, "the live design shows Wall 2 now: it is the re-created issue that must not");
  assert.equal(now.has(S1), false, "the live design no longer has the spline");
  assert.deepEqual(reread.polylines!.find((e) => e.id === P1)!.points[1], [4000, -1100], "and the live polyline is where it was moved to");
});

test("an issue recorded after objects could be put on layers but before the layer table was kept with an issue is refused with a sentence, not shown as if every layer were visible", () => {
  const { design } = withCurves("recreate-old");
  const issued = issue(design, "issue-a", "2026-10-30T00:00:00Z");
  const old = structuredClone(issued.issues![0]);
  delete old.snapshot!.drawingLayers;
  assert.ok(old.snapshot!.walls.some((w: { layerId?: string }) => w.layerId), "its objects still carry layer ids");
  assert.throws(() => issuedDrawing(old, sheetOf(design)), /before the drawing layers were kept/);
  const next = issue(revise(issued, setLayerVisible(issued, EXISTING, true)), "issue-b", "2026-10-31T00:00:00Z", "Next");
  assert.throws(() => compareDrawingRevisions(old, next.issues![1]), /before the drawing layers were kept/);
  // Any kind of object on a layer is enough, a polyline on its own as much as a wall.
  const onlyPolylines = revise(issued, moveToLayer(moveToLayer(issued, [S1, S2, design.walls[1].id], "layer-default"), [P1], DRAFTING));
  const frozen = issue(onlyPolylines, "issue-c", "2026-11-01T00:00:00Z", "Polylines only").issues![1];
  assert.equal(frozen.snapshot!.walls.some((w: { layerId?: string }) => w.layerId), false);
  assert.equal(frozen.snapshot!.splines!.some((s: { layerId?: string }) => s.layerId), false);
  delete frozen.snapshot!.drawingLayers;
  assert.throws(() => issuedDrawing(frozen, sheetOf(design)), /before the drawing layers were kept/);
  // And an issue whose objects are all on the default layer needs no table: nothing in it says which layers were hidden.
  const plain = structuredClone(frozen);
  plain.snapshot!.polylines = plain.snapshot!.polylines!.map((p: { layerId?: string }) => ({ ...p, layerId: undefined }));
  assert.equal(issuedDrawing(plain, sheetOf(design)).drawingLayers, undefined);
});

test("a revision delta reports the polylines and splines added, removed and changed between two issues, and a layer shown or hidden", () => {
  const { design, level } = withCurves("delta-curves");
  const a = issue(design, "issue-a", "2026-10-30T00:00:00Z", "Tender");
  let d = revise(a, movePolylinePoint(a, P1, 1, [4000, -1100]));
  d = removeEntity(d, P2);
  d = revise(d, addPolyline(d, level, SQUARE.map(([x, y]) => [x + 5000, y] as Point), true, () => P3).draft);
  d = revise(d, setSplineTolerance(d, S1, 5));
  d = removeEntity(d, S2);
  d = revise(d, addSpline(d, level, WAVE.map(([x, y]) => [x, y + 3000] as Point), 1, () => S3).draft);
  d = revise(d, setLayerVisible(d, EXISTING, true));
  d = revise(d, addLayer(d, "Notes", () => uid(903)).draft);
  d = revise(d, { ...d, designRevision: "B" });
  const b = issue(d, "issue-b", "2026-10-31T00:00:00Z", "Revision B");
  const report = compareDrawingRevisions(a.issues![0], b.issues![1]);
  const ids = (category: string, status: string) => itemsOf(report, category, status).map((i) => i.id);
  assert.deepEqual(ids("Polyline", "added"), [`polylines:${P3}`]);
  assert.deepEqual(ids("Polyline", "removed"), [`polylines:${P2}`]);
  assert.deepEqual(ids("Polyline", "changed"), [`polylines:${P1}`]);
  assert.deepEqual(itemsOf(report, "Polyline", "changed")[0].changes, ["points: 1 of 4 points moved"]);
  assert.deepEqual(ids("Spline", "added"), [`splines:${S3}`]);
  assert.deepEqual(ids("Spline", "removed"), [`splines:${S2}`]);
  assert.deepEqual(ids("Spline", "changed"), [`splines:${S1}`]);
  assert.deepEqual(itemsOf(report, "Spline", "changed")[0].changes, ["tolerance: 1 → 5"]);
  assert.deepEqual(itemsOf(report, "Layer", "changed").map((i) => [i.id, i.changes]), [[`drawingLayers:${EXISTING}`, ["Existing: hidden → shown"]]]);
  // What was added or removed is told in one line each, with its layer when it is not on the default one.
  assert.deepEqual(itemsOf(report, "Polyline", "added")[0].changes, ["4 points, closed"]);
  assert.deepEqual(itemsOf(report, "Polyline", "removed")[0].changes, ["3 points, open, layer Drafting"]);
  assert.deepEqual(itemsOf(report, "Spline", "added")[0].changes, ["6 control points, tolerance 1 mm"]);
  assert.deepEqual(itemsOf(report, "Spline", "removed")[0].changes, ["6 control points, tolerance 1 mm, layer Existing"]);
  assert.equal(report.summary.hasChanges, true);
  assert.deepEqual(report.annotations.unavailable, [], "nothing is unavailable: both issues kept what a comparison needs");
  assert.deepEqual(itemsOf(report, "Layer", "added").map((i) => [i.id, i.changes]), [[`drawingLayers:${uid(903)}`, ["Notes: added, shown, unlocked"]]]);
  assert.equal(report.annotations.items.filter((i) => /^(Polyline|Spline|Layer)$/.test(i.category)).length, 8);
});

test("a layer renamed, locked or removed between two issues is a change of the layer and not of the objects on it", () => {
  const { design, wall2 } = withCurves("delta-layer-edits");
  const a = issue(design, "issue-a", "2026-10-30T00:00:00Z");
  let d = revise(a, renameLayer(a, EXISTING, "Old building"));
  d = revise(d, setLayerLocked(d, DRAFTING, true));
  d = revise(d, { ...d, designRevision: "B" });
  const b = issue(d, "issue-b", "2026-10-31T00:00:00Z", "B");
  const report = compareDrawingRevisions(a.issues![0], b.issues![1]);
  assert.deepEqual(report.geometry.walls.changed, [], `Wall 2 (${wall2}) is on the renamed layer and did not change`);
  assert.deepEqual(itemsOf(report, "Spline", "changed"), [], "nor did the spline on it");
  assert.deepEqual(itemsOf(report, "Layer", "changed").map((i) => [i.id, i.changes]), [
    [`drawingLayers:${DRAFTING}`, ["Drafting: unlocked → locked"]],
    [`drawingLayers:${EXISTING}`, ["Existing: renamed to Old building"]],
  ]);
  const emptied = revise(a, moveToLayer(moveToLayer(a, [P1, P2], "layer-default"), [S1, S2, wall2], "layer-default"));
  const gone = issue(revise(emptied, removeLayer(emptied, DRAFTING)), "issue-c", "2026-11-01T00:00:00Z", "C");
  assert.deepEqual(itemsOf(compareDrawingRevisions(a.issues![0], gone.issues![1]), "Layer", "removed").map((i) => [i.id, i.changes]), [[`drawingLayers:${DRAFTING}`, ["Drafting: removed"]]]);
});

test("the delta says what changed in a polyline in a sentence, however many points it has", () => {
  const { design, level } = withCurves("delta-long");
  const many: Point[] = Array.from({ length: 2000 }, (_, i) => [i * 10, (i % 7) * 100]);
  const withLong = revise(design, addPolyline(design, level, many, false, () => P3).draft);
  const a = issue(withLong, "issue-a", "2026-10-30T00:00:00Z");
  let d = revise(a, movePolylinePoint(a, P3, 1500, [15001, 99]));
  d = revise(d, { ...d, designRevision: "B" });
  const b = issue(d, "issue-b", "2026-10-31T00:00:00Z", "B");
  const [changed] = itemsOf(compareDrawingRevisions(a.issues![0], b.issues![1]), "Polyline", "changed");
  assert.deepEqual(changed.changes, ["points: 1 of 2000 points moved"]);
  // A point added or taken out is a change of count, said as one.
  const shorter = structuredClone(a.issues![0]);
  shorter.snapshot!.polylines = shorter.snapshot!.polylines!.map((p: { id: string; points: Point[] }) => (p.id === P3 ? { ...p, points: p.points.slice(0, 1999) } : p));
  const [counted] = itemsOf(compareDrawingRevisions(shorter, a.issues![0]), "Polyline", "changed");
  assert.deepEqual(counted.changes, ["points: 1999 → 2000 points"]);
});

test("two issues of the same polylines, splines and layers report nothing about them, and plain designs report no comparison as unavailable for them", () => {
  const { design } = withCurves("delta-same");
  const a = issue(design, "issue-a", "2026-10-30T00:00:00Z");
  const next = revise(a, { ...a, designRevision: "B" });
  const b = issue(next, "issue-b", "2026-10-31T00:00:00Z", "B");
  const same = compareDrawingRevisions(a.issues![0], b.issues![1]);
  assert.deepEqual(same.annotations.items.filter((i) => /^(Polyline|Spline|Layer)$/.test(i.category)), []);
  const plain = validateProject(demonstration("delta-plain"));
  plain.address = "Issued address"; plain.designRevision = "A";
  const p1 = issue(plain, "plain-a", "2026-10-30T00:00:00Z");
  const p2 = issue(revise(p1, { ...p1, designRevision: "B" }), "plain-b", "2026-10-31T00:00:00Z", "B");
  const report = compareDrawingRevisions(p1.issues![0], p2.issues![1]);
  assert.deepEqual(report.annotations.unavailable, []);
  assert.deepEqual(report.annotations.items, []);
  const live = compareDrawingRevisions(p1.issues![0], p2);
  assert.deepEqual(live.annotations.unavailable, [], "a live design with no polylines is none, not unavailable");
});

test("an object moved to another layer between two issues is reported with the layer names, in a wall as in a reference line", () => {
  const { design, level } = withCurves("delta-layer-names");
  const withLine = revise(design, { ...design, lines: [...design.lines, { id: uid(41), revision: 1, a: [0, 0] as Point, b: [1000, 0] as Point, levelId: level }] });
  const a = issue(withLine, "issue-a", "2026-10-30T00:00:00Z");
  const wall1 = withLine.walls[0].id;
  let d = revise(a, moveToLayer(a, [wall1, uid(41)], DRAFTING));
  d = revise(d, { ...d, designRevision: "B" });
  const b = issue(d, "issue-b", "2026-10-31T00:00:00Z", "B");
  const report = compareDrawingRevisions(a.issues![0], b.issues![1]);
  assert.deepEqual(report.geometry.walls.changed.find((w) => w.id === wall1)!.changes, ["Layer changed General → Drafting"]);
  assert.deepEqual(itemsOf(report, "Line", "changed").find((i) => i.id === `lines:${uid(41)}`)!.changes, ["layer: General → Drafting"]);
});

test("the issued-versus-model check differs when a polyline, a spline or a free dimension was added after the issue, or a layer was shown or hidden: it misses nothing a sheet prints", () => {
  const { design, level } = withCurves("consistency-curves");
  const issued = issue(design, "issue-a", "2026-10-30T00:00:00Z");
  assert.equal(checkIssuedDrawings(issued).status, "agree");
  assert.equal(checkIssuedDrawings(revise(issued, { ...issued, name: "Renamed" })).status, "agree", "a rename changes nothing a sheet prints");
  const sentence = (p: ArchitectProject) => checkIssuedDrawings(p).findings.map((f) => f.message).join(" ");
  const polyline = revise(issued, addPolyline(issued, level, [[0, 0], [1000, 0]], false, () => P3).draft);
  assert.equal(checkIssuedDrawings(polyline).status, "differ");
  assert.match(sentence(polyline), /0 elements changed, 1 added, 0 removed\./);
  const spline = revise(issued, addSpline(issued, level, WAVE, 1, () => S3).draft);
  assert.equal(checkIssuedDrawings(spline).status, "differ");
  assert.match(sentence(spline), /0 elements changed, 1 added, 0 removed\./);
  const free = revise(issued, { ...issued, freeDimensions: [{ id: FREE, revision: 1, levelId: level, a: [0, 0] as Point, b: [3000, 0] as Point, offset: 500 }] });
  assert.equal(checkIssuedDrawings(free).status, "differ");
  assert.match(sentence(free), /0 elements changed, 1 added, 0 removed\./);
  const edited = revise(issued, movePolylinePoint(issued, P1, 1, [4000, -1100]));
  assert.match(sentence(edited), /1 element changed, 0 added, 0 removed\./, "a polyline that moved is a changed element");
  const shown = revise(issued, setLayerVisible(issued, EXISTING, true));
  const finding = checkIssuedDrawings(shown).findings[0];
  assert.equal(checkIssuedDrawings(shown).status, "differ", "showing a layer changes what the sheets would print");
  assert.match(finding.message, /0 elements changed, 0 added, 0 removed\. 1 layer is shown or hidden differently\./);
  assert.equal(finding.numbers?.layersShownOrHidden, 1);
  const hidden = revise(issued, setLayerVisible(issued, DRAFTING, false));
  assert.match(checkIssuedDrawings(hidden).findings[0].message, /1 layer is shown or hidden differently\./);
  assert.equal(checkIssuedDrawings(revise(issued, addLayer(issued, "Notes", () => uid(903)).draft)).status, "agree", "a new layer with nothing on it prints nothing");
  assert.equal(checkIssuedDrawings(revise(shown, setLayerVisible(shown, EXISTING, false))).status, "agree", "put back as it was issued, it is in step again");
});

// ---- the free-dimension rule (the chief's decision, 2026-10-30) -----------------------------------------------------------------------------------------------------------------------------
// From now on every issue stores the free-dimension list, an empty one when the design has none, so a missing list means only that the issue was made before the rule. The delta lists free dimensions
// added, removed and changed when both revisions recorded the list, and otherwise says so in one line and never assumes the list was empty.

const F1 = uid(31), F2 = uid(32), F3 = uid(33);
const free = (level: string, id: string, length: number, offset: number, rise = 0) => ({ id, revision: 1, levelId: level, a: [0, 0] as Point, b: [length, rise] as Point, offset });
/** A plain design with revision A, and the same design with the free dimensions given. */
function withFree(name: string, list: { id: string; length: number; offset: number }[]) {
  const plain = validateProject(demonstration(name));
  plain.address = "Issued address"; plain.designRevision = "A";
  const level = plain.levels[0].id;
  return { plain, level, design: list.length ? revise(plain, { ...plain, freeDimensions: list.map((f) => free(level, f.id, f.length, f.offset)) }) : plain };
}
const notRecorded = (report: ReturnType<typeof compareDrawingRevisions>) => report.annotations.unavailable.filter((line) => /^Free dimensions were not recorded in /.test(line));
/** An issue as it was made before the rule: no free-dimension list in its frozen design. */
const beforeTheRule = (record: ReturnType<typeof issue>["issues"] extends (infer R)[] | undefined ? R : never) => { const old = structuredClone(record); delete old.snapshot!.freeDimensions; return old; };

test("every issue stores the free-dimension list, an empty one when the design has none, so a missing list means only that the issue was made before this rule", () => {
  const { plain, design } = withFree("free-stored", [{ id: F1, length: 3000, offset: 500 }]);
  const none = issue(plain, "none", "2026-10-30T00:00:00Z").issues![0].snapshot!;
  assert.deepEqual(none.freeDimensions, [], "a design with none stores an empty list");
  assert.equal("plotStyles" in none, false, "what is still stored only when declared is still not stored");
  const some = issue(design, "some", "2026-10-30T00:00:00Z");
  const snapshot = some.issues![0].snapshot!;
  assert.deepEqual(snapshot.freeDimensions, design.freeDimensions);
  design.freeDimensions![0].offset += 999;
  some.freeDimensions![0].offset += 777;
  assert.equal(snapshot.freeDimensions![0].offset, 500, "the record holds a copy");
  const reread = validateProject(JSON.parse(JSON.stringify(some)));
  assert.deepEqual(reread.issues![0].snapshot, snapshot);
  const old = beforeTheRule(some.issues![0]);
  const stillValid = validateProject({ ...JSON.parse(JSON.stringify(some)), issues: [old] });
  assert.equal(stillValid.issues![0].snapshot!.freeDimensions, undefined, "an issue made before the rule still validates and reads back as it was");
  assert.equal(issuedDrawing(old, sheetOf(plain)).freeDimensions, undefined, "and can still be re-created");
});

test("the delta lists free dimensions added, removed and changed when both issues recorded the list", () => {
  const { design, level } = withFree("free-delta", [{ id: F1, length: 3000, offset: 500 }, { id: F2, length: 2000, offset: 400 }]);
  const a = issue(design, "issue-a", "2026-10-30T00:00:00Z", "Tender");
  let d = revise(a, { ...a, freeDimensions: [{ ...a.freeDimensions![0], offset: 800 }, free(level, F3, 4000, 600, 3000)] });
  d = revise(d, { ...d, designRevision: "B" });
  const b = issue(d, "issue-b", "2026-10-31T00:00:00Z", "Revision B");
  const report = compareDrawingRevisions(a.issues![0], b.issues![1]);
  const ids = (status: string) => itemsOf(report, "Free dimension", status).map((i) => i.id);
  assert.deepEqual(ids("added"), [`freeDimensions:${F3}`]);
  assert.deepEqual(ids("removed"), [`freeDimensions:${F2}`]);
  assert.deepEqual(ids("changed"), [`freeDimensions:${F1}`]);
  assert.deepEqual(itemsOf(report, "Free dimension", "added")[0].changes, ["5000 mm between its two points, offset 600 mm"]);
  assert.deepEqual(itemsOf(report, "Free dimension", "removed")[0].changes, ["2000 mm between its two points, offset 400 mm"]);
  assert.deepEqual(itemsOf(report, "Free dimension", "changed")[0].changes, ["offset: 500 → 800"]);
  assert.deepEqual(notRecorded(report), [], "both issues recorded the list: nothing to say about it");
  assert.equal(report.summary.hasChanges, true);
});

test("when an issue was made before the rule the delta says so in one line under the drafting annotations and never assumes its list was empty", () => {
  const { design, level } = withFree("free-before", [{ id: F1, length: 3000, offset: 500 }]);
  const a = issue(design, "issue-a", "2026-10-30T00:00:00Z", "Tender");
  let d = revise(a, { ...a, freeDimensions: [...a.freeDimensions!, free(level, F3, 4000, 600)] });
  d = revise(d, { ...d, designRevision: "B" });
  const b = issue(d, "issue-b", "2026-10-31T00:00:00Z", "Revision B");
  const oldA = beforeTheRule(a.issues![0]), oldB = beforeTheRule(b.issues![1]);
  const onlyA = compareDrawingRevisions(oldA, b.issues![1]);
  assert.deepEqual(notRecorded(onlyA), ["Free dimensions were not recorded in Rev A"]);
  assert.deepEqual(itemsOf(onlyA, "Free dimension", "added").concat(itemsOf(onlyA, "Free dimension", "changed")), [], "Rev B has two free dimensions and nothing is called added: Rev A's list is unknown, not empty");
  const onlyB = compareDrawingRevisions(a.issues![0], oldB);
  assert.deepEqual(notRecorded(onlyB), ["Free dimensions were not recorded in Rev B"]);
  assert.deepEqual(itemsOf(onlyB, "Free dimension", "removed"), [], "and nothing is called removed either");
  const twin = structuredClone(oldA); twin.id = "twin";
  assert.deepEqual(notRecorded(compareDrawingRevisions(oldA, twin)), ["Free dimensions were not recorded in Rev A"], "two issues of the same revision are named once");
  const both = compareDrawingRevisions(oldA, oldB);
  assert.deepEqual(notRecorded(both), ["Free dimensions were not recorded in Rev A and Rev B"]);
  assert.equal(both.annotations.items.filter((i) => i.category === "Free dimension").length, 0);
  assert.ok(onlyA.annotations.unavailable.indexOf(notRecorded(onlyA)[0]) >= 0, "the line is among the delta's unavailable lines, which the panel shows under the drafting annotations");
});

test("the live design always has its free-dimension list, an absent one meaning none: an issue compared with it is not called unrecorded for the design's sake", () => {
  const { plain, design } = withFree("free-live", [{ id: F1, length: 3000, offset: 500 }]);
  const a = issue(plain, "issue-a", "2026-10-30T00:00:00Z", "Tender");
  const live = compareDrawingRevisions(a.issues![0], design);
  assert.deepEqual(itemsOf(live, "Free dimension", "added").map((i) => i.id), [`freeDimensions:${F1}`], "the issue recorded none and the live design has one");
  assert.deepEqual(notRecorded(live), []);
  const plainLive = compareDrawingRevisions(a.issues![0], plain);
  assert.deepEqual(notRecorded(plainLive), [], "a live design with no list at all is a design with none");
  const withOne = issue(design, "issue-w", "2026-10-31T00:00:00Z", "With one");
  const goneLive = compareDrawingRevisions(withOne.issues![0], plain);
  assert.deepEqual(itemsOf(goneLive, "Free dimension", "removed").map((i) => i.id), [`freeDimensions:${F1}`], "the issue recorded a free dimension and the live design, with no list at all, has none: it is removed");
  assert.deepEqual(notRecorded(goneLive), []);
  const oldLive = compareDrawingRevisions(beforeTheRule(a.issues![0]), design);
  assert.deepEqual(notRecorded(oldLive), ["Free dimensions were not recorded in Rev A"], "only the issue is named");
  assert.equal(itemsOf(oldLive, "Free dimension", "added").length, 0);
});

// ---- Q-07: the issued-versus-model check and the free-dimension list (the chief's decision, 2026-10-30) ----------------------------------------------------------------------------------------
// An issue that did not record the free-dimension list cannot say whether free dimensions were on its sheets, so the check says they were not measured and never calls a later one added.

test("the issued-versus-model check says free dimensions were not measured when the issue did not record the list, and never calls a free dimension drawn since added", () => {
  const { plain, level } = withFree("free-consistency", []);
  const issued = issue(plain, "issue-q", "2026-10-30T00:00:00Z");
  const old = { ...issued, issues: [beforeTheRule(issued.issues![0])] };
  const notes = (p: ArchitectProject) => checkIssuedDrawings(p).findings.filter((f) => f.code === "issue-free-dimensions-not-measured");
  assert.equal(checkIssuedDrawings(old).status, "agree", "same model revision: made from the model as it is now");
  const later = revise(old, { ...old, freeDimensions: [free(level, F1, 3000, 500)] });
  const result = checkIssuedDrawings(later);
  assert.equal(result.status, "agree", "a free dimension drawn since is not a difference the check can measure: it is not called added");
  assert.equal(notes(later).length, 1, "it says so in a note");
  assert.equal(notes(later)[0].state, "note", "a note, not a difference: the panel counts differing findings");
  assert.match(notes(later)[0].message, /Free dimensions were not measured: this issue did not record its free-dimension list\./);
  assert.doesNotMatch(result.findings.map((f) => f.message).join(" "), /added/);
  assert.equal(result.summary, "The latest issued drawing set matches the model for what could be measured; free dimensions were not recorded.", "the headline says what was measured, not that the sheets still show the model");
  assert.doesNotMatch(result.findings.map((f) => f.message).join(" "), /still show/, "and no sentence under it says the sheets still show the model");
  const none = revise(old, { ...old, designRevision: "B" });
  assert.equal(notes(none).length, 1, "the note is made for an issue without the list whatever the model has, because what the issue held is not known");
  // Something else that a sheet prints changed: the check differs on that and still says the free dimensions were not measured.
  const polyline = revise(old, addPolyline(old, level, [[0, 0], [1000, 0]], false, () => P3).draft);
  const differ = checkIssuedDrawings(revise(polyline, { ...polyline, freeDimensions: [free(level, F1, 3000, 500)] }));
  assert.equal(differ.status, "differ");
  assert.match(differ.findings.map((f) => f.message).join(" "), /0 elements changed, 1 added, 0 removed\./, "only the polyline is counted");
  assert.match(differ.findings.map((f) => f.message).join(" "), /Free dimensions were not measured/);
  // An issue that recorded the list is measured as before.
  const recorded = issue(revise(plain, { ...plain, freeDimensions: [free(level, F1, 3000, 500)] }), "issue-r", "2026-10-30T00:00:00Z");
  assert.equal(notes(recorded).length, 0);
  const drawn = revise(recorded, { ...recorded, freeDimensions: [...recorded.freeDimensions!, free(level, F2, 2000, 500)] });
  assert.equal(checkIssuedDrawings(drawn).status, "differ", "a free dimension drawn after a recorded list is added");
  assert.match(checkIssuedDrawings(drawn).findings[0].message, /0 elements changed, 1 added, 0 removed\./);
  assert.equal(notes(drawn).length, 0);
  assert.equal(checkIssuedDrawings(revise(recorded, { ...recorded, designRevision: "B" })).summary, "The latest issued drawing set still shows the model.", "an issue that recorded the list keeps the plain sentence");
});
