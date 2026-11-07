// Shared by the U-10 naming journey (naming.mjs): the synthetic designs written to the browser's storage through the page's own modules, the Design workspace opened on them, the reader of the rows of a preview card, and
// an independent oracle for the words that should name each object (written here from the stored records, not taken from the app). Real pointer and keyboard events from there. Headless Chromium (walk-lib.mjs).
import { plan, chooseTool } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

export const shown = (n) => String(Math.round(n * 1000) / 1000);
export const at = (pt) => `${shown(pt[0])}, ${shown(pt[1])}`;
export const ARROW = String.fromCharCode(8594);
export const ELLIPSIS = String.fromCharCode(8230);

/** The rows of the preview card as a person reads them: the object's id, the words that name it, and what happens to it. */
export const previewItems = (page) =>
  page.getByTestId("affected-items-preview").locator("li").evaluateAll((lis) =>
    lis.map((li) => ({
      id: li.getAttribute("data-id"),
      label: (li.querySelector("b")?.textContent ?? "").replace(/\s+/g, " ").trim(),
      detail: (li.querySelector(".affected-preview-detail")?.textContent ?? "").replace(/\s+/g, " ").trim(),
    })),
  );
export const distinct = (labels) => new Set(labels).size === labels.length;

/**
 * What each object of a design should be called in a preview, worked out from the stored records. An object with a name of its own (a wall, an opening, a slab, a roof, a grid, a room tag) is not in this map: the app's own
 * label is right for it. The others say where they are.
 */
export function oracle(p) {
  const out = new Map();
  const wall = (id) => p.walls.find((w) => w.id === id)?.name ?? "a wall";
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  for (const c of p.circles) out.set(c.id, `Reference circle at ${at(c.center)}, radius ${shown(c.radius)}`);
  for (const a of p.arcs) out.set(a.id, `Curve at ${at(a.center)}, radius ${shown(a.radius)}`);
  for (const l of p.lines) out.set(l.id, `Reference line from ${at(l.a)} to ${at(l.b)}`);
  for (const e of p.polylines ?? []) out.set(e.id, `Polyline of ${plural(e.points.length, "point", "points")} from ${at(e.points[0])}`);
  for (const e of p.splines ?? []) out.set(e.id, `Spline of ${plural(e.controlPoints.length, "control point", "control points")} from ${at(e.controlPoints[0])}`);
  for (const d of p.dimensions) out.set(d.id, `Dimension of ${wall(d.wallId)}, offset ${shown(d.offset)}`);
  for (const d of p.freeDimensions ?? []) out.set(d.id, `Free dimension from ${at(d.a)} to ${at(d.b)}`);
  for (const i of p.blockInstances ?? []) out.set(i.id, `Block ${(p.blockDefinitions ?? []).find((d) => d.id === i.definitionId)?.name ?? ""} at ${at(i.at)}`);
  for (const n of p.placedNotes ?? []) out.set(n.id, `Note ${n.text.split("\n")[0].trim()} at ${at(n.point)}`);
  return out;
}

/**
 * The design written to the browser's storage from the page's own modules, then the Design workspace opened on it, in the drawing studio, fitted, with the Select tool.
 *   batch    the batch-fields fixture: the demonstration and one more of each kind a batch edit has a field for
 *   crowded  the same with a reference line, a polyline, a spline, a block Marker (made of two more lines) inserted twice, and two notes with the same words at different places
 */
export async function start(page, variant) {
  const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
  await page.evaluate(async ({ id, variant }) => {
    const fixture = await import("/src/studio/architect/batchFields.fixture.ts"), { revise } = await import("/src/studio/architect/model.ts");
    let p = fixture.batchFieldsDesign(id);
    if (variant === "crowded") {
      const curves = await import("/src/studio/architect/draftingCurves.ts"), blocks = await import("/src/studio/architect/blocks.ts"), notes = await import("/src/studio/architect/notes.ts");
      const level = p.levels[0].id;
      p = revise(p, curves.addPolyline(p, level, [[500, -1500], [2500, -2000], [4500, -1500]], false, () => "poly-1").draft);
      p = revise(p, curves.addSpline(p, level, [[5000, 6500], [5800, 7200], [6800, 6600], [7600, 7300]], 1, () => "spline-1").draft);
      const q = structuredClone(p);
      q.lines.push(
        { id: "line-1", revision: 1, levelId: level, a: [6000, -1800], b: [6800, -1800] },
        { id: "mark-a", revision: 1, levelId: level, a: [21000, 4000], b: [22000, 4000] },
        { id: "mark-b", revision: 1, levelId: level, a: [21500, 3500], b: [21500, 4500] },
      );
      p = revise(p, q);
      const ids = ["block-def-marker", "block-inst-1"];
      let n = 0;
      p = blocks.defineBlock(p, { name: "Marker", ids: ["mark-a", "mark-b"], base: [21500, 4000], attributes: [] }, () => ids[n++]).project;
      p = blocks.insertBlock(p, { definitionId: "block-def-marker", levelId: level, at: [26000, 0], values: {} }, () => "block-inst-2").project;
      p = notes.addNote(p, { levelId: level, point: [4000, 2000], text: "Check the sill" });
      p = notes.addNote(p, { levelId: level, point: [8000, 2000], text: "Check the sill" });
    }
    localStorage.setItem("xray:architect:v1:" + encodeURIComponent(id), JSON.stringify(p));
    localStorage.removeItem("xray:architect:history:v1:" + encodeURIComponent(id));
  }, { id: jobId, variant });
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1000);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(900);
  await plan(page).waitFor();
  await chooseTool(page, "Fit"); await chooseTool(page, "Select");
}
