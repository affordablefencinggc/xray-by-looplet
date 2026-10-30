// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-28-chrome-audit-D-15/browser/d15-seed.mjs. Outputs go to this package. Nothing else changed.
// Runs inside the page (vite dev serves the real source modules). Builds a synthetic design with two issued revisions and a later working draft.
export async function seed(jobId) {
  const model = await import("/src/studio/architect/model.ts");
  const { changeAuthoredSheets } = await import("/src/studio/architect/authoredSheetSet.ts");
  const { reviewIssueSet } = await import("/src/studio/architect/issueSet.ts");
  const { recordDrawingIssue } = await import("/src/studio/architect/issueHistory.ts");
  const { architectKey } = await import("/src/studio/architect/persistence.ts");
  let p = model.demonstration(jobId);
  // Wall corners are assigned to the first wall in id order, so random ids would move area between walls from run to run.
  const ids = new Map(); let n = 0;
  p = JSON.parse(JSON.stringify(p).split(JSON.stringify(jobId)).map(part => part.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, id => {
    if (!ids.has(id)) ids.set(id, `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`);
    return ids.get(id);
  })).join(JSON.stringify(jobId)));
  p = changeAuthoredSheets(p, { type: "add" });
  p = changeAuthoredSheets(p, { type: "add" });
  p.walls.push({ id: "wall-d15-screen", revision: 1, levelId: p.levels[0].id, name: "Temporary Screen", a: [1000, 5000], b: [3000, 5000], height: 2400,
    layers: [{ id: "d15-screen-ply", name: "Ply Screen", thickness: 12, kind: "solid", hatch: "timber", densityKgM3: null, rateM2: 40, supplierReference: "PLY-12", rateRevision: "1", wastePercent: 0 }] });
  p.designRevision = "A";
  p = model.validateProject(p);
  p = recordDrawingIssue(p, reviewIssueSet(p, p.sheetSet.sheets.map(s => s.id), "For Review"), new Date("2026-10-01T00:00:00Z"));
  // Revision B: lengthen and raise one wall, drop one wall, add an internal partition, add a sheet.
  const q = structuredClone(p), level = q.levels[0].id;
  const lengthened = q.walls[0]; lengthened.b = [lengthened.b[0] + 2000, lengthened.b[1]]; lengthened.height = 3200;
  const dropped = q.walls.splice(q.walls.findIndex(w => w.id === "wall-d15-screen"), 1)[0];
  q.walls.push({ id: "wall-d15-partition", revision: 1, levelId: level, name: "Internal Partition", a: [2000, 2000], b: [6000, 2000], height: 2700,
    layers: [{ id: "d15-stud", name: "Steel Stud Framing", thickness: 90, kind: "assembly", hatch: "timber", densityKgM3: null, rateM2: 65, supplierReference: "SS-90", rateRevision: "1", wastePercent: 5 }] });
  q.designRevision = "B"; q.revision += 1;
  let r = changeAuthoredSheets(model.validateProject(q), { type: "add" });
  r = recordDrawingIssue(r, reviewIssueSet(r, r.sheetSet.sheets.map(s => s.id), "For Construction"), new Date("2026-10-15T00:00:00Z"));
  // Working draft C: one further wall height change after Rev B was issued.
  const w = structuredClone(r); w.walls[1].height = 3000; w.designRevision = "C"; w.revision += 1;
  const finalProject = model.validateProject(w);
  localStorage.setItem(architectKey(jobId), JSON.stringify(finalProject));
  return { issues: finalProject.issues.map(i => ({ id: i.id, rev: i.designRevision, purpose: i.purpose, sheets: i.sheets.length })),
    changed: { lengthened: lengthened.id, dropped: dropped.id, added: "wall-d15-partition", draftHeight: finalProject.walls[1].id }, wallCount: finalProject.walls.length };
}
