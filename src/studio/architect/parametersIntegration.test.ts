import test from "node:test";
import assert from "node:assert/strict";
import { demonstration, validateProject } from "./model.ts";
import { addOffsetWall, addRectangleRoom, setParameter } from "./parameters.ts";
import { exportDxf, importDxf } from "./exchange.ts";
import { designBackupPreview } from "./importPreview.ts";
import { authoredSheets } from "./authoredSheetSet.ts";
import { recordDrawingIssue } from "./issueHistory.ts";
import { reviewIssueSet } from "./issueSet.ts";
import { issuedDrawing } from "./issuedDrawing.ts";
import { compareDrawingRevisions } from "./revisionDelta.ts";

// C-11: a design with parameters is still a design: it round-trips through its DXF, an issue freezes its walls as they were whatever a parameter does later, a restore preview names the parameters.
let seq = 0;
const nid = () => `pi-${++seq}`;
function design() {
  const p0 = validateProject(demonstration("parameters-integration"));
  p0.address = "Issued address"; p0.designRevision = "A";
  const made = addRectangleRoom(p0, { levelId: p0.levels[0].id, origin: [20000, 1000], widthName: "Width", width: 4200, depthName: "Depth", depth: 3000 }, nid);
  const off = addOffsetWall(made.project, { baseWallId: made.wallIds[0]!, distanceName: "Skin", distance: 300, side: "right" }, nid);
  return { p: off.project, ids: made.wallIds, offsetId: off.wallId };
}
const near = (a: readonly number[], b: readonly number[]) => a.every((x, i) => Math.abs(x - b[i]!) < 1e-6);

test("an unchanged DXF restores the design with its parameters and constraints exactly; a file changed in CAD is read as geometry and holds no constraint", async () => {
  const { p } = design();
  const text = await exportDxf(p);
  const same = await importDxf(text, p.id);
  assert.equal(same.parametric, true);
  assert.deepEqual(same.project.parameters, p.parameters);
  assert.deepEqual(same.project.constraints, p.constraints);
  const edited = text.replace("\n11\n24200\n", "\n11\n24300\n");
  assert.notEqual(edited, text);
  const changed = await importDxf(edited, "j1");
  assert.equal(changed.parametric, false);
  assert.equal(changed.project.parameters, undefined);
  assert.equal(changed.project.constraints, undefined);
});

test("an issue freezes the walls as they were: after a parameter changes, the re-created sheet draws the old room and the revision delta lists the moved walls", () => {
  const { p, ids, offsetId } = design();
  const issue = recordDrawingIssue(p, reviewIssueSet(p, [authoredSheets(p).activeId], "Tender"), new Date("2026-10-30T00:00:00Z"), () => "issue-1");
  const wider = { ...setParameter(issue, "Width", 6000), designRevision: "B" };
  const live = validateProject({ ...wider });
  const frozen = issuedDrawing(live.issues![0], authoredSheets(live).activeId);
  const room = frozen.walls.find((w) => w.id === ids[0]!)!;
  assert.ok(near(room.b, [24200, 1000]), "the re-created sheet draws the room as issued");
  assert.equal(frozen.constraints, undefined, "the frozen drawing holds no constraint to fight its frozen walls");
  assert.ok(near(live.walls.find((w) => w.id === ids[0]!)!.b, [26000, 1000]), "the live design has the new width");
  const second = recordDrawingIssue(live, reviewIssueSet(live, [authoredSheets(live).activeId], "Tender"), new Date("2026-10-31T00:00:00Z"), () => "issue-2");
  const report = compareDrawingRevisions(second.issues!.find((i) => i.id === "issue-1")!, second.issues!.find((i) => i.id === "issue-2")!);
  assert.deepEqual(report.geometry.walls.changed.map((w) => w.id).sort(), [ids[0]!, ids[1]!, ids[2]!, offsetId].sort(), "the delta lists every wall the width moved: the three that change length or place and the offset wall that follows");
});

test("a restore preview names the parameters and constraints the design brings", () => {
  const { p } = design();
  const preview = designBackupPreview(validateProject(demonstration("preview-current")), p);
  assert.deepEqual(preview.incoming.holds.find((h) => h.label === "parameters"), { label: "parameters", count: 3, text: "3 parameters" });
  assert.deepEqual(preview.incoming.holds.find((h) => h.label === "constraints"), { label: "constraints", count: 2, text: "2 constraints" });
  assert.equal(preview.current.holds.find((h) => h.label === "parameters")!.count, 0);
});
