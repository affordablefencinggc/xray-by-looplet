import test from "node:test";
import assert from "node:assert/strict";
import { authoredSheets } from "./authoredSheetSet.ts";
import { demonstration, validateProject, type ArchitectProject, type Point } from "./model.ts";
import { recordDrawingIssue } from "./issueHistory.ts";
import { reviewIssueSet } from "./issueSet.ts";
import { issuedDrawing } from "./issuedDrawing.ts";
import { primitives } from "./drawing.ts";
import { compareDrawingRevisions } from "./revisionDelta.ts";
import { checkIssuedDrawings } from "../consistency.ts";
import { defineBlock, insertBlock, redefineBlock, setBlockAttribute } from "./blocks.ts";

// C-10: an issued drawing freezes its blocks (a re-created sheet must draw them), the delta and the issued-versus-model check see them, and the conversion reports say what each format does with them.
let seq = 0;
const nid = () => `bis-${++seq}`;
function design() {
  const p0 = validateProject(demonstration("blocks-issues"));
  p0.address = "Issued address"; p0.designRevision = "A";
  const level = p0.levels[0].id;
  const p = validateProject({ ...p0, lines: [{ id: "l1", revision: 1, levelId: level, a: [1000, -3000] as Point, b: [2000, -3000] as Point }, { id: "c-keep", revision: 1, levelId: level, a: [0, -4000] as Point, b: [10, -4000] as Point }], circles: [{ id: "c1", revision: 1, levelId: level, center: [1500, -2500] as Point, radius: 200 }] });
  const made = defineBlock(p, { name: "Tick", ids: ["l1", "c1"], base: [1000, -3000], attributes: [{ tag: "NO", defaultValue: "1" }] }, nid);
  return { p: made.project, level, id: made.instanceId!, defId: made.definitionId };
}
const issue = (p: ArchitectProject, id = "issue-1", at = "2026-10-30T00:00:00Z") => recordDrawingIssue(p, reviewIssueSet(p, [authoredSheets(p).activeId], "Tender"), new Date(at), () => id);
const revise = (p: ArchitectProject, next: ArchitectProject): ArchitectProject => ({ ...next, revision: p.revision + 1 });

test("an issue freezes the block definitions and instances as copies, stores neither key for a design without blocks, and reads back as recorded", () => {
  const { p } = design();
  const issued = issue(p), snap = issued.issues![0].snapshot!;
  assert.deepEqual(snap.blockDefinitions, p.blockDefinitions);
  assert.deepEqual(snap.blockInstances, p.blockInstances);
  assert.notEqual(snap.blockInstances, p.blockInstances);
  const plain = issue(validateProject(demonstration("no-blocks")), "i2").issues![0].snapshot!;
  assert.equal("blockDefinitions" in plain, false);
  assert.equal("blockInstances" in plain, false);
  const back = validateProject(JSON.parse(JSON.stringify(issued)));
  assert.deepEqual(back.issues![0].snapshot!.blockInstances, p.blockInstances);
});

test("a re-created earlier issue draws the blocks it was issued with, whatever the design has done to them since", () => {
  const { p, level, id, defId } = design();
  const issued = issue(p);
  // The live design redefines the block from other shapes and edits an attribute, then removes the instance.
  const live = revise(issued, validateProject({ ...issued, blockInstances: [] }));
  const model = issuedDrawing(live.issues![0], authoredSheets(live).activeId);
  const marks = primitives(model, level).filter((m) => m.id === id);
  assert.equal(marks.filter((m) => m.kind === "line").length, 1);
  assert.equal(marks.filter((m) => m.kind === "circle").length, 1);
  assert.deepEqual(marks.filter((m) => m.kind === "text").map((m) => m.text), ["1"]);
  assert.equal(model.blockDefinitions![0].id, defId);
  assert.equal(primitives(live, level).some((m) => m.id === id), false, "the live design no longer draws it");
});

test("the revision delta lists block instances added, removed and changed, and a definition that changed, each in a sentence", () => {
  const { p, level, id, defId } = design();
  const a = issue(p, "issue-a", "2026-10-30T00:00:00Z");
  let b = insertBlock(a, { definitionId: defId, levelId: level, at: [9000, 0], rotation: 90, scale: 2 }, nid).project;
  b = setBlockAttribute(b, id, "NO", "Q-9");
  const second = insertBlock(b, { definitionId: defId, levelId: level, at: [0, 0] }, nid).project;
  const issuedB = issue(second, "issue-b", "2026-10-31T00:00:00Z");
  const report = compareDrawingRevisions(a.issues![0], issuedB.issues!.find((i) => i.id === "issue-b")!);
  const by = (category: string, status: string) => report.annotations.items.filter((i) => i.category === category && i.status === status);
  assert.equal(by("Block", "added").length, 2);
  assert.match(by("Block", "added")[0].changes.join(" "), /Tick, at -?\d+, -?\d+/);
  assert.equal(by("Block", "changed").length, 1);
  assert.match(by("Block", "changed")[0].changes.join(" | "), /values: .*Q-9/);
  // A definition changed between two issues.
  const redefined = redefineBlock(issuedB, { definitionId: defId, ids: ["c-keep"], base: [0, -4000], attributes: [{ tag: "NO", defaultValue: "1" }], keepOriginals: false });
  const c = issue(revise(issuedB, redefined), "issue-c", "2026-11-01T00:00:00Z");
  const r2 = compareDrawingRevisions(issuedB.issues!.find((i) => i.id === "issue-b")!, c.issues!.find((i) => i.id === "issue-c")!);
  const def = r2.annotations.items.filter((i) => i.category === "Block definition" && i.status === "changed");
  assert.equal(def.length, 1);
  assert.match(def[0].changes.join(" | "), /members: 2 -> 1 shapes|members: 2 → 1 shapes/);
  assert.equal(r2.annotations.unavailable.some((u) => /Block/.test(u)), false, "nothing about blocks is called unavailable when both recorded their blocks");
});

test("a design whose issue froze no blocks compares as having none, never as unavailable", () => {
  const plain = validateProject(demonstration("plain-blocks-delta"));
  plain.designRevision = "A";
  const first = issue(plain, "p1", "2026-10-30T00:00:00Z"), second = issue(revise(first, validateProject({ ...first })), "p2", "2026-10-31T00:00:00Z");
  const r = compareDrawingRevisions(first.issues![0], second.issues![1]);
  assert.equal(r.annotations.unavailable.some((u) => /Block/.test(u)), false);
  assert.equal(r.annotations.items.some((i) => /Block/.test(i.category)), false);
});

test("the issued-versus-model check counts a block instance added after the issue, or a definition changed, as a difference", () => {
  const { p, level, defId } = design();
  const issued = issue(p);
  assert.equal(checkIssuedDrawings(issued).status, "agree");
  const added = revise(issued, validateProject({ ...issued, ...insertBlock(issued, { definitionId: defId, levelId: level, at: [0, 0] }, nid).project }));
  assert.equal(checkIssuedDrawings(added).status, "differ");
  assert.match(checkIssuedDrawings(added).findings.map((f) => f.message).join(" "), /1 added/);
  const moved = revise(issued, validateProject({ ...issued, blockInstances: issued.blockInstances!.map((i) => ({ ...i, at: [i.at[0] + 100, i.at[1]] as Point })) }));
  assert.match(checkIssuedDrawings(moved).findings.map((f) => f.message).join(" "), /1 element changed/);
  const redefined = revise(issued, redefineBlock(issued, { definitionId: defId, ids: ["c-keep"], base: [0, -4000], attributes: [{ tag: "NO", defaultValue: "1" }] }));
  assert.equal(checkIssuedDrawings(redefined).status, "differ", "a redefined block changes what the sheets print");
});

test("the issued-versus-model check sees a block definition that changed with its instances as they were (an attribute's default)", () => {
  const { p } = design();
  const issued = issue(p);
  assert.equal(checkIssuedDrawings(issued).status, "agree");
  const changed = revise(issued, validateProject({ ...issued, blockDefinitions: issued.blockDefinitions!.map((d) => ({ ...d, attributes: d.attributes.map((a) => ({ ...a, defaultValue: "9" })) })) }));
  assert.equal(checkIssuedDrawings(changed).status, "differ");
});
