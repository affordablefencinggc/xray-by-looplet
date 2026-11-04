import { demonstration, revise, validateProject, type ArchitectProject, type Point } from "./model.ts";
import { addLayer, moveToLayer, setLayerLocked, setLayerVisible } from "./drawingLayers.ts";
import { addPolyline, addSpline } from "./draftingCurves.ts";
import { defineBlock, insertBlock, setBlockAttribute } from "./blocks.ts";
import { addNote } from "./notes.ts";
import { anchorAt } from "./dimensionAnchors.ts";
import { authoredSheets } from "./authoredSheetSet.ts";
import { reviewIssueSet } from "./issueSet.ts";
import { recordDrawingIssue } from "./issueHistory.ts";
import { createAlterationBasis } from "./alterationStage.ts";
import { appendAlterationDraft, createAlterationDraft } from "./alterationDrafts.ts";

/**
 * C-08 on a richer design: the demonstration building and, with it, everything a transform has to leave alone or carry: three layers (Annotation shown, Existing hidden, Frozen locked) with an object on each of the last two, far
 * from the building; an open and a closed polyline and a spline on the Annotation layer; a block of a line and a circle with an attribute, inserted twice; two notes (one with a leader); a free dimension attached to two wall ends and a loose one; an
 * issued drawing set (revision A, "Tender") that freezes all of that; and a saved alteration draft. Ids are fixed names so a test or a journey can name them. The building stays within x 0 to 9000 and y 0 to 6000 (the demonstration),
 * and everything the fixture adds that a window should take lies inside x -1000 to 10000 and y -2500 to 7500; the hidden and the locked objects lie at x 30000 and beyond.
 */
export const RICH = {
  annotation: "00000000-0000-4000-8000-000000000a01", existing: "00000000-0000-4000-8000-000000000a02", frozen: "00000000-0000-4000-8000-000000000a03",
  open: "00000000-0000-4000-8000-000000000b01", closed: "00000000-0000-4000-8000-000000000b02", spline: "00000000-0000-4000-8000-000000000b03", hiddenPolyline: "00000000-0000-4000-8000-000000000b04", lockedPolyline: "00000000-0000-4000-8000-000000000b05",
  blockLine: "00000000-0000-4000-8000-000000000c01", blockCircle: "00000000-0000-4000-8000-000000000c02", definition: "00000000-0000-4000-8000-000000000c03", instanceA: "00000000-0000-4000-8000-000000000c04", instanceB: "00000000-0000-4000-8000-000000000c05",
  noteA: "00000000-0000-4000-8000-000000000d01", noteB: "00000000-0000-4000-8000-000000000d02", freeDimension: "00000000-0000-4000-8000-000000000e01", looseDimension: "00000000-0000-4000-8000-000000000e02", draft: "00000000-0000-4000-8000-000000000f01", issue: "issue-rich-a",
};
const ids = (list: string[]) => { let i = 0; return () => list[i++] ?? `rich-${i}`; };

export function richDesign(jobId = "rich-design"): ArchitectProject {
  const base = demonstration(jobId);
  // The building is existing work (a surveyed lifecycle), as an alteration draft needs; a copy of it starts as new work.
  for (const element of [...base.walls, ...base.openings, ...base.slabs, ...base.roofs]) element.lifecycle = { status: "existing", reference: "Survey A" };
  let p = validateProject(base);
  p.address = "1 Synthetic Street";
  p.designRevision = "A";
  const level = p.levels[0].id;
  const step = (draft: ArchitectProject) => { p = revise(p, draft); };
  // The layers.
  for (const [id, name] of [[RICH.annotation, "Annotation"], [RICH.existing, "Existing"], [RICH.frozen, "Frozen"]] as const) step(addLayer(p, name, () => id).draft);
  // Curves inside the window.
  const open = addPolyline(p, level, [[500, -1500], [2500, -2000], [4500, -1500]] as Point[], false, () => RICH.open); step(open.draft);
  const closed = addPolyline(p, level, [[10, 6500], [1500, 6500], [1500, 7300], [10, 7300]] as Point[], true, () => RICH.closed); step(closed.draft);
  const spline = addSpline(p, level, [[5000, 6500], [5800, 7200], [6800, 6600], [7600, 7300], [8400, 6700], [9400, 7200]] as Point[], 1, () => RICH.spline); step(spline.draft);
  step(moveToLayer(p, [RICH.open, RICH.closed, RICH.spline], RICH.annotation));
  // A block of a line and a circle with an attribute, inserted twice.
  const drafted = structuredClone(p);
  drafted.lines.push({ id: RICH.blockLine, revision: 1, levelId: level, a: [6000, -1800], b: [6800, -1800] });
  drafted.circles.push({ id: RICH.blockCircle, revision: 1, levelId: level, center: [6400, -1800], radius: 200 });
  step(drafted);
  const block = defineBlock(p, { name: "Marker", ids: [RICH.blockLine, RICH.blockCircle], base: [6400, -1800], attributes: [{ tag: "TAG", defaultValue: "M1" }] }, ids([RICH.definition, RICH.instanceA]));
  p = revise(p, block.project);
  p = revise(p, insertBlock(p, { definitionId: RICH.definition, levelId: level, at: [8200, -1800], rotation: 0, scale: 1, values: { TAG: "M2" } }, ids([RICH.instanceB])).project);
  p = revise(p, setBlockAttribute(p, RICH.instanceA, "TAG", "M1")); // both instances carry an attribute value of their own
  // Notes, one with a leader.
  const withNotes = addNote(addNote(p, { levelId: level, point: [3000, 8000 - 400], text: "Check on site", heightMm: 3.5 }), { levelId: level, point: [1200, -1000], text: "Bin store", leaderTo: [1200, 100] });
  p = revise(p, { ...withNotes, placedNotes: withNotes.placedNotes!.map((n, i) => ({ ...n, id: i === 0 ? RICH.noteA : RICH.noteB })) });
  step(moveToLayer(p, [RICH.noteA, RICH.noteB], RICH.annotation));
  // A free dimension attached to two wall ends: its ends are the ends of the first wall.
  const first = p.walls[0], q = structuredClone(p);
  q.freeDimensions = [...(q.freeDimensions ?? []), { id: RICH.freeDimension, revision: 1, levelId: level, a: first.a, b: first.b, offset: 650, aRef: anchorAt(q, level, first.a)!, bRef: anchorAt(q, level, first.b)! }];
  q.freeDimensions!.push({ id: RICH.looseDimension, revision: 1, levelId: level, a: [500, -2300], b: [3500, -2300], offset: 400 });
  step(q);
  // The hidden and the locked layers each hold a polyline, far from the building.
  const hidden = addPolyline(p, level, [[30000, 0], [31000, 500], [32000, 0]] as Point[], false, () => RICH.hiddenPolyline); step(hidden.draft);
  const locked = addPolyline(p, level, [[30000, 3000], [31000, 3500], [32000, 3000]] as Point[], false, () => RICH.lockedPolyline); step(locked.draft);
  step(moveToLayer(p, [RICH.hiddenPolyline], RICH.existing));
  step(moveToLayer(p, [RICH.lockedPolyline], RICH.frozen));
  step(setLayerVisible(p, RICH.existing, false));
  step(setLayerLocked(p, RICH.frozen, true));
  // The issued set, then a saved alteration draft.
  const sheetId = authoredSheets(p).activeId;
  p = recordDrawingIssue(p, reviewIssueSet(p, [sheetId], "Tender"), new Date("2026-11-01T00:00:00Z"), () => RICH.issue);
  const draft = createAlterationDraft(p, createAlterationBasis(p, "Reviewed survey A"), "before", { levelId: level, view: "plan" }, { id: RICH.draft, savedAt: "2026-11-02T00:00:00.000Z" });
  p = revise(p, appendAlterationDraft(p, draft));
  return validateProject(p);
}
