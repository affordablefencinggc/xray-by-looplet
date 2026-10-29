// How long the vector sheet PDF takes to build (w-services, 2026-10-29). Uses the app's own demonstration design
// (src/studio/architect/model.ts, synthetic) and copies of its walls side by side at 1x, 10x and 40x.
// Run: node --experimental-strip-types proof/growth/2026-10-29-ux-export-stop/timing/sheet-pdf-timing.ts
import { exportDrawingPdf } from "../../../../src/studio/architect/sheets.ts";
import { demonstration } from "../../../../src/studio/architect/model.ts";
const p = demonstration("timing") as unknown as { walls: { id: string; a: number[]; b: number[] }[] };
for (const scale of [1, 10, 40]) {
  const big = structuredClone(p);
  big.walls = [];
  for (let i = 0; i < scale; i++) for (const w of p.walls) big.walls.push({ ...structuredClone(w), id: i === 0 ? w.id : w.id + "-" + i, a: [w.a[0] + i * 20000, w.a[1]], b: [w.b[0] + i * 20000, w.b[1]] });
  const t = performance.now();
  const bytes = await exportDrawingPdf(big as never);
  console.log(`walls ${big.walls.length}: ${Math.round(performance.now() - t)} ms, ${bytes.length} bytes`);
}
