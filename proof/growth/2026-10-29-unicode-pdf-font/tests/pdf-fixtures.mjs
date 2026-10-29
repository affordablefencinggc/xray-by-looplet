// The PDFs the checks in this folder read: a sheet, an issue set, a material snapshot and a recreated issued sheet, made by whatever sheets.ts and issuedDrawingPdf.ts are in the tree.
// The design is synthetic (the demonstration project); `names` decides what its free-text fields hold.
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const load = (file) => import(pathToFileURL(path.join(root, "src/studio/architect", file)).href);

export async function makePdfs(names = {}) {
  const [{ demonstration, validateProject }, sheets, { authoredSheets, changeAuthoredSheets }, { reviewIssueSet }, { recordDrawingIssue }, { exportIssuedDrawingPdf }] =
    await Promise.all([load("model.ts"), load("sheets.ts"), load("authoredSheetSet.ts"), load("issueSet.ts"), load("issueHistory.ts"), load("issuedDrawingPdf.ts")]);
  let n = 0;
  let p = demonstration("pdf-fixtures");
  p.name = names.name ?? "Courtyard studio / demonstration";
  p.address = names.address ?? "12 Main Street";
  p.walls[0].name = names.wall ?? p.walls[0].name;
  p = changeAuthoredSheets(p, { type: "add" }, () => `fixture-${++n}`);
  p = validateProject(p);
  const ids = authoredSheets(p).sheets.map((sheet) => sheet.id);
  const review = reviewIssueSet(p, ids, names.purpose ?? "For tender", { signOff: { checker: names.checker ?? "A. Checker", limitations: names.limitations ?? "Geometry only; not structural" } });
  const issuedAt = new Date("2026-10-24T01:00:00Z");
  const t = {};
  const time = async (label, make) => { const start = performance.now(); const value = await make(); t[label] = Math.round(performance.now() - start); return value; };
  const sheet = await time("sheet", () => sheets.exportDrawingPdf(p));
  const issueSet = await time("issueSet", () => sheets.exportIssueSetPdf(p, review, issuedAt));
  const snapshot = await time("snapshot", async () => (await sheets.exportMaterialSnapshotPdf(p)).bytes);
  const recorded = recordDrawingIssue(p, review, issuedAt, () => "fixture-issue");
  const issued = await time("issuedSheet", async () => (await exportIssuedDrawingPdf(recorded.issues[0], ids[0])).bytes);
  return { sheet, issueSet, snapshot, issued, milliseconds: t };
}
