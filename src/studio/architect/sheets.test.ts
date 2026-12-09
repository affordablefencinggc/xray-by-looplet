import assert from "node:assert/strict";
import { test } from "node:test";
import { demonstration, validateProject, wallThickness } from "./model.ts";
import { pdfTextRuns } from "./pdfTestReader.ts";
import {
  DIMENSION_BASIS_NOTE,
  drawingBounds,
  exportDrawingPdf,
  planDimensionPrimitives,
  sheetViewports,
  viewportBox,
} from "./sheets.ts";

function distPointToSegment(pt: [number, number], a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(pt[0] - a[0], pt[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / lenSq));
  return Math.hypot(pt[0] - (a[0] + t * dx), pt[1] - (a[1] + t * dy));
}

test("#94 plan dimensions emit overall width/depth, wall-run chains, opening sizes/positions, and explicit basis note in preview and PDF", async () => {
  const project = validateProject({
    ...demonstration("sheets-94-demo"),
    dimensions: [],
    freeDimensions: [],
  });
  const planVp = sheetViewports(project).find((v) => v.view === "plan")!;
  assert.ok(planVp, "plan viewport exists");

  const { items, box } = viewportBox(project, planVp);
  const bounds = drawingBounds(items);
  const textStrings = items.filter((i) => i.kind === "text" && i.text).map((i) => i.text!);

  // 1. Overall width and depth dimensions
  assert.ok(textStrings.some((t) => t.startsWith("OVERALL W ")), "overall width present in preview");
  assert.ok(textStrings.some((t) => t.startsWith("OVERALL D ")), "overall depth present in preview");

  // 2. Wall-run dimension chains & opening position/width/size callouts
  const levelWalls = project.walls.filter((w) => w.levelId === planVp.levelId && w.lifecycle?.status !== "demolished");
  for (const wall of levelWalls) {
    assert.ok(
      items.some((i) => i.id === `auto-chain-${wall.id}`),
      `wall-run chain line emitted for ${wall.id}`,
    );
  }
  const levelWallIds = new Set(levelWalls.map((w) => w.id));
  for (const opening of project.openings.filter((o) => levelWallIds.has(o.wallId))) {
    const expectedPrefix = `${opening.tag} ${Math.round(opening.width)}x${Math.round(opening.height)} @ ${Math.round(opening.offset)}`;
    assert.ok(
      textStrings.some((t) => t === expectedPrefix),
      `opening position & size "${expectedPrefix}" emitted in preview`,
    );
  }

  // 3. Explicit measurement-basis note
  assert.ok(textStrings.includes(DIMENSION_BASIS_NOTE), "dimension basis note emitted in preview");

  // 4. Sits inside drawingBounds and inside viewport box (never clipped)
  const autoItems = planDimensionPrimitives(project, planVp.levelId, Number(planVp.scale));
  for (const item of autoItems) {
    const pts = item.points ?? (item.center ? [item.center] : []);
    for (const [px, py] of pts) {
      assert.ok(
        px >= bounds.min[0] - 1e-6 && px <= bounds.max[0] + 1e-6 &&
          py >= bounds.min[1] - 1e-6 && py <= bounds.max[1] + 1e-6,
        `point [${px}, ${py}] sits inside drawingBounds`,
      );
      assert.ok(
        px >= box[0] - 1 && px <= box[0] + box[2] + 1 &&
          py >= box[1] - 1 && py <= box[1] + box[3] + 1,
        `point [${px}, ${py}] sits inside viewport box without clipping`,
      );
    }
  }

  // 5. >= 10 pt clearance from host wall face on chain lines & labels
  const scale = Number(planVp.scale);
  const tenPtInModel = 10 * (25.4 / 72) * scale;
  for (const wall of levelWalls) {
    const halfT = wallThickness(wall) / 2;
    const chainLine = autoItems.find((i) => i.id === `auto-chain-${wall.id}`)!;
    assert.ok(chainLine && chainLine.points?.length === 2);
    for (const pt of chainLine.points!) {
      const dist = distPointToSegment(pt, wall.a, wall.b);
      assert.ok(
        dist - halfT >= tenPtInModel - 1e-3,
        `chain clearance from wall ${wall.id} face is ${(dist - halfT).toFixed(1)} mm (>= ${tenPtInModel.toFixed(1)} mm = 10 pt)`,
      );
    }
  }

  // 6. Exported PDF carries identical overall, opening, and basis note strings
  const pdfBytes = await exportDrawingPdf(project);
  const runs = await pdfTextRuns(pdfBytes);
  const pdfText = runs.map((r) => r.text).join("\n");
  assert.ok(pdfText.includes("OVERALL W "), "overall width appears in PDF");
  assert.ok(pdfText.includes("OVERALL D "), "overall depth appears in PDF");
  assert.ok(pdfText.includes(DIMENSION_BASIS_NOTE), "dimension basis note appears in PDF");
  for (const opening of project.openings.filter((o) => levelWallIds.has(o.wallId))) {
    const expected = `${opening.tag} ${Math.round(opening.width)}x${Math.round(opening.height)} @ ${Math.round(opening.offset)}`;
    assert.ok(pdfText.includes(expected), `PDF carries opening chain text "${expected}"`);
  }
});

test("#94 plan dimensions emit even when custom dimensions are already authored", async () => {
  const withCustom = validateProject(demonstration("sheets-94-with-custom"));
  assert.ok((withCustom.dimensions ?? []).length > 0);
  const pdfText = (await pdfTextRuns(await exportDrawingPdf(withCustom))).map((r) => r.text).join("\n");
  assert.ok(pdfText.includes("OVERALL W "));
  assert.ok(pdfText.includes("OVERALL D "));
  assert.ok(pdfText.includes(DIMENSION_BASIS_NOTE));
});

test("exportDrawingPdf handles structural columns whose halo circle has fill: 'none' without NaN RGB errors", async () => {
  const base = demonstration("sheets-column-halo");
  const withColumn = validateProject({
    ...base,
    columns: [
      {
        id: "col-1",
        revision: 1,
        levelId: base.levels[0].id,
        name: "C1",
        center: [4500, 3000],
        shape: "round",
        widthMm: 250,
        depthMm: 250,
        heightMm: 2700,
        material: "steel",
      },
    ],
  });
  const pdfBytes = await exportDrawingPdf(withColumn);
  assert.ok(pdfBytes.byteLength > 500, "PDF with circular column exports cleanly");
  const runs = await pdfTextRuns(pdfBytes);
  assert.ok(runs.some((r) => r.text.includes("C1")), "column tag appears in exported PDF");
});
