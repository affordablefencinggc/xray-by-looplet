import test from "node:test";
import assert from "node:assert/strict";
import { demonstration, distance, validateProject, type ArchitectProject, type Wall } from "./model.ts";
import { recordDrawingIssue, type IssueRecord } from "./issueHistory.ts";
import { reviewIssueSet } from "./issueSet.ts";
import { changeAuthoredSheets } from "./authoredSheetSet.ts";
import { compareDrawingRevisions, extractProjectModel } from "./revisionDelta.ts";

function freeWall(p: ArchitectProject, id: string, name: string, y: number, layer: string, rateM2: number): Wall {
  return {
    ...structuredClone(p.walls[0]), id, revision: 1, name, a: [0, y], b: [10000, y], height: 2700,
    layers: [{ id: `${id}-l`, name: layer, thickness: 200, kind: "solid", hatch: "concrete", densityKgM3: 2200, rateM2, supplierReference: id, rateRevision: "1", wastePercent: 0 }],
  };
}

function issue(p: ArchitectProject, purpose: string, at: string): { project: ArchitectProject; record: IssueRecord } {
  const ids = p.sheetSet!.sheets.map((s) => s.id);
  const project = recordDrawingIssue(p, reviewIssueSet(p, ids, purpose), new Date(at));
  return { project, record: project.issues!.find((i) => i.designRevision === p.designRevision)! };
}

/** Two issued revisions with one known edit of each kind. */
function twoIssues() {
  let base = changeAuthoredSheets(demonstration("d15"), { type: "add" });
  base.designRevision = "A";
  base.walls.push(freeWall(base, "d15-garden", "Garden wall", 15000, "Garden block", 100));
  base = validateProject(base);
  const a = issue(base, "Tender", "2026-10-22T01:00:00Z");

  const next = structuredClone(a.project);
  next.designRevision = "B";
  next.revision += 1;
  next.walls = next.walls.filter((w) => w.id !== "d15-garden");
  next.walls.push(freeWall(next, "d15-boundary", "Boundary wall", 20000, "Boundary block", 120));
  const raised = next.walls[2];
  raised.height += 300;
  const door = next.openings.find((o) => o.kind === "door")!;
  door.width += 100;
  next.slabs[0].thickness += 50;
  next.roofs[0].eaves += 150;
  const b = issue(validateProject(next), "Construction", "2026-10-22T02:00:00Z");
  return { a: a.record, b: b.record, raised, door, slab: next.slabs[0], roof: next.roofs[0] };
}

test("two issued revisions report added, removed and changed geometry by element", () => {
  const { a, b, raised, door, slab, roof } = twoIssues();
  const report = compareDrawingRevisions(a, b);

  assert.deepEqual([report.baseline.revision, report.target.revision], ["A", "B"]);
  assert.deepEqual([report.baseline.purpose, report.target.purpose], ["Tender", "Construction"]);
  const g = report.geometry;
  assert.deepEqual(g.walls.added.map((w) => w.id), ["d15-boundary"]);
  assert.deepEqual(g.walls.removed.map((w) => w.id), ["d15-garden"]);
  assert.deepEqual(g.walls.changed.map((c) => [c.id, c.changes]), [[raised.id, ["Height changed 2700mm → 3000mm"]]]);
  assert.deepEqual(g.openings.changed.map((c) => [c.id, c.changes]), [[door.id, [`Dimensions changed ${door.width - 100}×${door.height}mm → ${door.width}×${door.height}mm`]]]);
  assert.deepEqual(g.slabs.changed.map((c) => [c.id, c.changes]), [[slab.id, [`Thickness changed ${slab.thickness - 50}mm → ${slab.thickness}mm`]]]);
  assert.deepEqual(g.roofs.changed.map((c) => [c.id, c.changes]), [[roof.id, [`Eaves overhang changed ${roof.eaves - 150}mm → ${roof.eaves}mm`]]]);
  assert.deepEqual([g.counts.totalAdded, g.counts.totalRemoved, g.counts.totalChanged], [1, 1, 4]);
  assert.equal(report.sheets.counts.changed + report.sheets.counts.added + report.sheets.counts.removed, 0);
  assert.equal(report.summary.hasChanges, true);
});

test("the quantity variance table carries exact baseline, target, variance and status per row", () => {
  const { a, b, raised } = twoIssues();
  const rows = new Map(compareDrawingRevisions(a, b).quantityVariance.allRows.map((r) => [r.id, r]));
  const row = (id: string) => { const r = rows.get(id); assert.ok(r, `missing variance row ${id}`); return r; };

  const near = (actual: number, expected: number, label: string) => assert.ok(Math.abs(actual - expected) < 1e-9, `${label}: ${actual} is not ${expected}`);
  const added = row("d15-boundary/d15-boundary-l");
  assert.deepEqual([added.status, added.baselineQuantity, added.percentVariance], ["added", 0, null]);
  near(added.targetQuantity, 27, "10 m x 2.7 m added wall"); near(added.variance, 27, "added variance");
  const removed = row("d15-garden/d15-garden-l");
  assert.deepEqual([removed.status, removed.targetQuantity], ["removed", 0]);
  near(removed.baselineQuantity, 27, "10 m x 2.7 m removed wall"); near(removed.variance, -27, "removed variance"); near(removed.percentVariance!, -100, "removed percent");

  const lengthM = distance(raised.a, raised.b) / 1000;
  const brick = row(`${raised.id}/${raised.layers[0].id}`);
  assert.equal(brick.status, "increased");
  // Net layer length after corner and opening deductions is 8.25 m, so +300 mm adds 2.475 m2.
  near(brick.variance, 2.475, "raised wall brickwork");
  assert.ok(brick.variance > 0 && brick.variance < lengthM * 0.3, "no more than the full-length strip");

  const cost = row("summary-cost");
  assert.equal(cost.status, "increased");
  near(cost.baselineQuantity, 2700, "baseline cost 27 m2 x $100"); near(cost.targetQuantity, 3240, "target cost 27 m2 x $120"); near(cost.variance, 540, "cost variance");
  for (const r of rows.values()) {
    assert.ok(Math.abs(r.targetQuantity - r.baselineQuantity - r.variance) < 1e-9, `${r.id} variance reconciles`);
    const expected = r.variance > 1e-4 ? (r.baselineQuantity === 0 ? "added" : "increased")
      : r.variance < -1e-4 ? (r.targetQuantity === 0 ? "removed" : "decreased") : "unchanged";
    if (r.category !== "Summary" || r.status !== "unchanged") assert.equal(r.status, expected, r.id);
  }
});

// The working design is compared as-is (issues are re-validated), so an edit that rebuilt
// an element object must not be reported as a change.
test("comparing the working design ignores key order in otherwise identical elements", () => {
  const { a } = twoIssues();
  const working = extractProjectModel(a);
  const reordered = structuredClone(working);
  const flip = <T extends object>(value: T): T => Object.fromEntries(Object.entries(value).reverse()) as T;
  reordered.walls = reordered.walls.map(flip);
  reordered.slabs = reordered.slabs.map(flip);
  reordered.levels = reordered.levels.map(flip);
  const report = compareDrawingRevisions(working, reordered);
  assert.deepEqual([report.geometry.counts.totalAdded, report.geometry.counts.totalRemoved, report.geometry.counts.totalChanged], [0, 0, 0]);
  assert.equal(report.summary.hasChanges, false);
});

test("comparing issues leaves both stored issue records unchanged", () => {
  const { a, b } = twoIssues();
  const before = JSON.stringify([a, b]);
  compareDrawingRevisions(a, b);
  assert.equal(JSON.stringify([a, b]), before);
});
