// T-08 review fixes: what the exact clip costs, and what the calculation budget lets through. Nothing here changes the app.
// Usage: node proof/growth/2026-10-28-t08-fixes/tests/timing.mjs [out.json]
// 1. The worst shapes for the clip: two sawtooth outlines, one turned a quarter, every edge of one crossing every edge of the other. Time per pair against its edge-pair visits (the product of the corner counts).
// 2. Ordinary rooms: groups of 12-corner outlines that all overlap, to show where the budget (150,000 edge pairs for a group) starts to hold a group.
// 3. The group the unit test uses (four 498-corner sawtooth outlines, two of each orientation): all six pairs clipped, which is what the scan did before the budget.
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const { prepareArea, coverShare, needsClip } = await import(pathToFileURL(resolve(root, "src/studio/takeoffAreaOverlap.ts")).href);

function sawtooth(corners, turned, height = 1000, width = 1000) {
  const teeth = corners - 2, dx = width / (teeth - 1), ring = [];
  for (let i = 0; i < teeth; i += 1) ring.push({ x: i * dx, y: (i % 2) * height });
  ring.push({ x: (teeth - 1) * dx, y: -10 }, { x: 0, y: -10 });
  return turned ? ring.map((p) => ({ x: p.y, y: p.x })) : ring;
}
const best = (fn, times = 3) => { let ms = Infinity; for (let i = 0; i < times; i += 1) { const t = performance.now(); fn(); ms = Math.min(ms, performance.now() - t); } return ms; };

const BUDGET = 150_000;
const sawtoothRows = [];
for (const corners of [20, 50, 100, 200, 300, 387, 400, 498]) {
  const a = prepareArea({ ring: sawtooth(corners, false) }), b = prepareArea({ ring: sawtooth(corners, true) });
  const visits = a.edges * b.edges, ms = best(() => coverShare(a, b));
  sawtoothRows.push({ corners, edgePairVisits: visits, ms: Math.round(ms * 10) / 10, microsecondsPerVisit: Math.round((ms * 1000 / visits) * 100) / 100, withinBudget: visits <= BUDGET });
}

// The group of four: what the scan would have spent on it without a budget.
const four = [sawtooth(498, false), sawtooth(498, true), sawtooth(498, false), sawtooth(498, true)].map((ring) => prepareArea({ ring }));
let fourVisits = 0;
const fourStarted = performance.now();
for (let i = 0; i < four.length; i += 1) for (let j = i + 1; j < four.length; j += 1) if (needsClip(four[i], four[j])) { fourVisits += four[i].edges * four[j].edges; coverShare(four[i], four[j]); }
const fourGroup = { areas: 4, corners: 498, pairsClipped: 6, edgePairVisits: fourVisits, ms: Math.round(performance.now() - fourStarted), heldByTheBudget: fourVisits > BUDGET };

// Rooms: n outlines of 12 corners (a rounded rectangle), each shifted a little so every pair overlaps; the budget is spent on pairs whose boxes overlap.
function room(shift) {
  const ring = [];
  for (let i = 0; i < 12; i += 1) { const t = (2 * Math.PI * i) / 12; ring.push({ x: 100 + shift + 40 * Math.cos(t) * (1 + 0.1 * Math.cos(3 * t)), y: 100 + shift * 0.5 + 30 * Math.sin(t) }); }
  return ring;
}
const roomRows = [];
for (const count of [10, 20, 30, 40, 50, 60]) {
  const rooms = Array.from({ length: count }, (_, i) => prepareArea({ ring: room(i * 0.7) }));
  let visits = 0, pairs = 0;
  const started = performance.now();
  for (let i = 0; i < rooms.length; i += 1) for (let j = i + 1; j < rooms.length; j += 1) if (needsClip(rooms[i], rooms[j])) { visits += rooms[i].edges * rooms[j].edges; pairs += 1; coverShare(rooms[i], rooms[j]); }
  roomRows.push({ areas: count, overlappingPairs: pairs, edgePairVisits: visits, ms: Math.round(performance.now() - started), heldByTheBudget: visits > BUDGET });
}

const result = { library: "polygon-clipping 0.15.7", node: process.version, budgetEdgePairVisits: BUDGET, sawtooth: sawtoothRows, fourSawtoothAreas: fourGroup, rooms: roomRows };
console.table(sawtoothRows);
console.log("four 498-corner areas, all six pairs clipped:", JSON.stringify(fourGroup));
console.table(roomRows);
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(result, null, 2) + "\n");
