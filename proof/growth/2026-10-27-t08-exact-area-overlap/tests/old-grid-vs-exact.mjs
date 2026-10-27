// T-08: the estimator this change replaced, side by side with the exact measure that replaces it, on named cases.
// Run from the repository root:  node --experimental-strip-types proof/growth/2026-10-27-t08-exact-area-overlap/tests/old-grid-vs-exact.mjs [out.json]
// OLD_GRID below is a verbatim copy of the removed code (areaCoverShare as it was at e6fe47a5): a 64 x 64 grid of cell centres over the smaller
// outline's bounding box, outer outlines only, deduction holes ignored. The exact measure is the app's own module.
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const { prepareArea, coverShare } = await import(pathToFileURL(resolve(root, "src/studio/takeoffAreaOverlap.ts")).href);

const G = 64;
const ringArea = (r) => { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += a.x * b.y - b.x * a.y; } return Math.abs(s) / 2; };
const inside = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i, i++) { const a = r[i], b = r[j]; if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c; } return c; };
const OLD_GRID = (left, right) => {
  const [small, large] = ringArea(left) <= ringArea(right) ? [left, right] : [right, left];
  const xs = small.map((p) => p.x), ys = small.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (!(x1 > x0) || !(y1 > y0)) return 0;
  let inSmall = 0, inBoth = 0;
  for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) {
    const x = x0 + ((i + 0.5) / G) * (x1 - x0), y = y0 + ((j + 0.5) / G) * (y1 - y0);
    if (!inside(small, x, y)) continue;
    inSmall += 1;
    if (inside(large, x, y)) inBoth += 1;
  }
  return inSmall === 0 ? 0 : inBoth / inSmall;
};

const rect = (x, y, w, h) => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
const frame = rect(10, 10, 80, 80); // a deduction 10 in from every edge of a 100 x 100 area (3600 net)
const HALF = 0.5, TOLERANCE = 1e-9;
const cases = [
  { name: "equal squares shifted by (50.5, 0): 49.5 percent shared", a: rect(0, 0, 100, 100), b: rect(50.5, 0, 100, 100) },
  { name: "equal squares shifted by (49.5, 0): 50.5 percent shared", a: rect(0, 0, 100, 100), b: rect(49.5, 0, 100, 100) },
  { name: "equal squares shifted by (50, 0): exactly half", a: rect(0, 0, 100, 100), b: rect(50, 0, 100, 100) },
  { name: "equal squares shifted by (3, 48): 50.44 percent shared", a: rect(0, 0, 100, 100), b: rect(3, 48, 100, 100) },
  { name: "equal squares shifted by (2, 49): 49.98 percent shared", a: rect(0, 0, 100, 100), b: rect(2, 49, 100, 100) },
  { name: "an area wholly inside another's deduction", a: rect(0, 0, 100, 100), aHoles: [frame], b: rect(20, 20, 60, 60) },
  { name: "an area straddling the frame: 10 of its 40 length is on it (25 percent)", a: rect(0, 0, 100, 100), aHoles: [frame], b: rect(0, 40, 40, 20) },
  { name: "the same outlines drawn twice (control)", a: rect(0, 0, 100, 100), b: rect(0, 0, 100, 100) },
];
const out = cases.map((c) => {
  const exact = coverShare(prepareArea({ ring: c.a, holes: c.aHoles ?? [] }), prepareArea({ ring: c.b }));
  const old = OLD_GRID(c.a, c.b);
  const oldHeld = old >= HALF, newHeld = exact >= HALF - TOLERANCE;
  return { case: c.name, exactShare: +exact.toFixed(6), oldGridShare: +old.toFixed(6), oldHeld, newHeld, changed: oldHeld !== newHeld };
});
for (const r of out) console.log(`${r.changed ? "CHANGED " : "same    "} exact ${r.exactShare.toFixed(4)}  old grid ${r.oldGridShare.toFixed(4)}  old ${r.oldHeld ? "held" : "clear"} -> new ${r.newHeld ? "held" : "clear"}  | ${r.case}`);
const summary = { oldEstimator: "64 x 64 grid over the smaller outline's bounding box, outer outlines only, holes ignored (verbatim from e6fe47a5)", cases: out,
  falseHoldsFixed: out.filter((r) => r.oldHeld && !r.newHeld).map((r) => r.case), falseMissesFixed: out.filter((r) => !r.oldHeld && r.newHeld).map((r) => r.case) };
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(summary, null, 2) + "\n");
