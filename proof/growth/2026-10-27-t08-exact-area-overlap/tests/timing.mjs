// T-08: what the exact measure costs at the limits the scan allows (60 areas in one item and sheet, 500 corners per area including deductions).
// Run from the repository root: node --experimental-strip-types proof/growth/2026-10-27-t08-exact-area-overlap/tests/timing.mjs [out.json]
// Every case is deliberately the expensive one: every area overlaps every other, so no pair is rejected by its bounding box.
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const { prepareArea, coverShare } = await import(pathToFileURL(resolve(root, "src/studio/takeoffAreaOverlap.ts")).href);

const polygon = (corners, radius, cx, cy, wobble = 0) =>
  Array.from({ length: corners }, (_, i) => { const a = (2 * Math.PI * i) / corners, r = radius * (1 + wobble * Math.sin(7 * a)); return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }; });

function run(name, shapes) {
  const t0 = performance.now();
  const prepared = shapes.map((s) => prepareArea(s));
  const t1 = performance.now();
  let pairs = 0, held = 0;
  for (let i = 0; i < prepared.length - 1; i++) for (let j = i + 1; j < prepared.length; j++) { pairs += 1; if (coverShare(prepared[i], prepared[j]) >= 0.5 - 1e-9) held += 1; }
  const t2 = performance.now();
  const row = { case: name, areas: shapes.length, pairs, held, prepareMs: Math.round(t1 - t0), pairsMs: Math.round(t2 - t1), totalMs: Math.round(t2 - t0) };
  console.log(`${name.padEnd(62)} areas ${String(row.areas).padStart(2)}  pairs ${String(pairs).padStart(4)}  held ${String(held).padStart(4)}  prepare ${String(row.prepareMs).padStart(5)} ms  pairs ${String(row.pairsMs).padStart(6)} ms`);
  return row;
}

const rows = [];
// 60 rectangles that all overlap each other
rows.push(run("60 rectangles, 4 corners, all overlapping", Array.from({ length: 60 }, (_, i) => ({ ring: [{ x: i, y: i }, { x: 100 + i, y: i }, { x: 100 + i, y: 100 + i }, { x: i, y: 100 + i }] }))));
// 60 areas of 500 corners (the corner limit), all overlapping, wobbly so the edges really cross
rows.push(run("60 areas, 500 corners each, all overlapping", Array.from({ length: 60 }, (_, i) => ({ ring: polygon(500, 100, i * 0.7, i * 0.4, 0.15) }))));
// 60 areas of 250 corners with a 250-corner deduction each (500 corners in all)
rows.push(run("60 areas, 250 corners + a 250-corner deduction, all overlapping", Array.from({ length: 60 }, (_, i) => ({ ring: polygon(250, 100, i * 0.7, i * 0.4, 0.1), holes: [polygon(250, 40, i * 0.7, i * 0.4, 0.1)] }))));
// The estimator this replaced, per pair, on the same 500-corner areas (a sample of pairs, not all 1770: it is slow). OLD_GRID is the verbatim old code, as in old-grid-vs-exact.mjs.
const G = 64;
const ringArea = (r) => { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += a.x * b.y - b.x * a.y; } return Math.abs(s) / 2; };
const inside = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i, i++) { const a = r[i], b = r[j]; if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c; } return c; };
const OLD_GRID = (l, r) => { const [sm, lg] = ringArea(l) <= ringArea(r) ? [l, r] : [r, l]; const xs = sm.map((p) => p.x), ys = sm.map((p) => p.y); const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); let a = 0, b = 0; for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) { const x = x0 + ((i + 0.5) / G) * (x1 - x0), y = y0 + ((j + 0.5) / G) * (y1 - y0); if (!inside(sm, x, y)) continue; a++; if (inside(lg, x, y)) b++; } return a ? b / a : 0; };
const big = Array.from({ length: 60 }, (_, i) => polygon(500, 100, i * 0.7, i * 0.4, 0.15));
const SAMPLE = 40;
const o0 = performance.now(); for (let k = 0; k < SAMPLE; k++) OLD_GRID(big[k], big[k + 1]); const oldPerPair = (performance.now() - o0) / SAMPLE;
const preparedBig = big.map((r) => prepareArea({ ring: r }));
const n0 = performance.now(); for (let k = 0; k < SAMPLE; k++) coverShare(preparedBig[k], preparedBig[k + 1]); const newPerPair = (performance.now() - n0) / SAMPLE;
console.log(`per pair on 500-corner areas (sample of ${SAMPLE}): old 64 x 64 grid ${oldPerPair.toFixed(2)} ms, exact ${newPerPair.toFixed(2)} ms (the exact figure excludes the one-off preparation, 7 ms for all 60 areas)`);
rows.push({ case: `per pair, 500-corner areas, sample of ${SAMPLE}`, oldGridMsPerPair: +oldPerPair.toFixed(3), exactMsPerPair: +newPerPair.toFixed(3) });
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify({ node: process.version, cases: rows }, null, 2) + "\n");
