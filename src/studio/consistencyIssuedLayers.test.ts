import { test } from "node:test";
import assert from "node:assert/strict";
import { demonstration, revise, validateProject, type ArchitectProject } from "./architect/model.ts";
import { authoredSheets } from "./architect/authoredSheetSet.ts";
import { recordDrawingIssue } from "./architect/issueHistory.ts";
import { reviewIssueSet } from "./architect/issueSet.ts";
import { DEFAULT_LAYER_ID, addLayer, moveToLayer, setLayerVisible } from "./architect/drawingLayers.ts";
import { checkIssuedDrawings } from "./consistency.ts";

/**
 * Q-07 and review finding 15 to 17's third (Codex A, review-2026-10-29 finding 17): an issue made in wave 28 froze objects that carry a layer id but not the design's layer table. Which layers its sheets
 * showed is then not known, so the issued-versus-model check says the layers were not measured and never that the sheets match, as the revision delta already refuses to re-create such an issue.
 */
const EXISTING = "00000000-0000-4000-8000-000000000902";
const issue = (p: ArchitectProject, id: string) => recordDrawingIssue(p, reviewIssueSet(p, [authoredSheets(p).activeId], "Tender"), new Date("2026-10-28T00:00:00Z"), () => id);
/** The issue as wave 28 stored it: the objects keep their layer ids, the layer table is not there. */
const withoutTable = (p: ArchitectProject): ArchitectProject => { const q = structuredClone(p); delete q.issues!.at(-1)!.snapshot!.drawingLayers; return q; };
const withoutFreeList = (p: ArchitectProject): ArchitectProject => { const q = structuredClone(p); delete q.issues!.at(-1)!.snapshot!.freeDimensions; return q; };
const codes = (p: ArchitectProject) => checkIssuedDrawings(p).findings.map((f) => f.code);
const text = (p: ArchitectProject) => checkIssuedDrawings(p).findings.map((f) => f.message).join(" ");

/** The finding's design: Wall 2 on the layer Existing, which was hidden when the drawing set was issued. */
function issuedWithExistingHidden(name: string) {
  let d = validateProject(demonstration(name));
  d.designRevision = "A";
  d = addLayer(d, "Existing", () => EXISTING).draft;
  d = moveToLayer(d, [d.walls[1]!.id], EXISTING);
  d = validateProject(setLayerVisible(d, EXISTING, false));
  return { issued: issue(d, "issue-layers") };
}

test("review finding 17: an issue that froze objects on layers without its layer table is not said to match: the layers were not measured", () => {
  const { issued } = issuedWithExistingHidden("q07-layers");
  // Revision 3: the same wall, and Existing is shown now. Nothing else changed.
  const old = withoutTable(issued), now = revise(old, setLayerVisible(old, EXISTING, true));
  const result = checkIssuedDrawings(now);
  assert.notEqual(result.summary, "The latest issued drawing set still shows the model.", "the sheets left Wall 2 out and the model shows it: they do not still show the model");
  assert.equal(result.summary, "The latest issued drawing set matches the model for what could be measured; the drawing layers were not recorded.");
  const note = result.findings.find((f) => f.code === "issue-layers-not-measured");
  assert.ok(note, codes(now).join(", "));
  assert.equal(note.state, "note", "a note, not a difference: what the layers were is not known either way");
  assert.equal(note.message, "Drawing layers were not measured: this issue froze objects on layers but not its layer table, so which of them its sheets showed is not known.");
  assert.doesNotMatch(text(now), /still show/);
  assert.doesNotMatch(text(now), /shown or hidden differently/, "no layer difference is made up against a table the issue did not keep");
});

test("review finding 17: the same history with the layer table kept is measured: the layer shown since is a difference", () => {
  const { issued } = issuedWithExistingHidden("q07-layers-kept");
  const now = revise(issued, setLayerVisible(issued, EXISTING, true));
  const result = checkIssuedDrawings(now);
  assert.equal(result.status, "differ");
  assert.match(text(now), /1 layer is shown or hidden differently\./);
  assert.ok(!codes(now).includes("issue-layers-not-measured"));
});

test("review finding 17: an issue with no layer table whose objects carry no layer is a design without layers and is measured as before", () => {
  const d = validateProject(demonstration("q07-no-layers"));
  d.designRevision = "A";
  const issued = issue(d, "issue-plain");
  assert.equal(issued.issues!.at(-1)!.snapshot!.drawingLayers, undefined, "a design without layers stores no table");
  const now = revise(issued, { ...issued, designRevision: "B" });
  assert.equal(checkIssuedDrawings(now).summary, "The latest issued drawing set still shows the model.");
  assert.ok(!codes(now).includes("issue-layers-not-measured"));
});

test("review finding 17: when both the layer table and the free-dimension list are missing the summary names both, and a real difference is still reported with the note", () => {
  const { issued } = issuedWithExistingHidden("q07-both");
  const old = withoutFreeList(withoutTable(issued));
  const same = revise(old, { ...old, designRevision: "B" });
  assert.equal(checkIssuedDrawings(same).summary, "The latest issued drawing set matches the model for what could be measured; free dimensions and the drawing layers were not recorded.");
  assert.deepEqual(codes(same).filter((c) => c.endsWith("not-measured")).sort(), ["issue-free-dimensions-not-measured", "issue-layers-not-measured"]);
  // A wall moved since the issue: the check differs on that and still says the layers were not measured.
  const moved = structuredClone(old);
  moved.walls[0]!.b = [moved.walls[0]!.b[0] + 500, moved.walls[0]!.b[1]];
  const differ = revise(old, moved);
  assert.equal(checkIssuedDrawings(differ).status, "differ");
  assert.ok(codes(differ).includes("issue-layers-not-measured"));
  assert.doesNotMatch(text(differ), /shown or hidden differently/);
  // General hidden since: what General was at the issue is not known either, so no layer difference is counted against the General-only table such an issue reads as.
  const generalHidden = revise(old, setLayerVisible(old, DEFAULT_LAYER_ID, false));
  assert.doesNotMatch(text(generalHidden), /shown or hidden differently/);
  assert.ok(codes(generalHidden).includes("issue-layers-not-measured"));
});
