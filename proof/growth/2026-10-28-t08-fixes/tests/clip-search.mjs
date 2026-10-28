// T-08 review fixes: the search that found the inputs behind finding 25. It looks for two valid-looking areas (corners on a 10-unit grid, each moved by 0 or by 1e-9 to 1e-5 of a source unit, which is what a
// traced corner that was meant to coincide with another looks like) whose exact overlap makes polygon-clipping throw. Deterministic: the same seed gives the same pairs.
// Usage: node proof/growth/2026-10-28-t08-fixes/tests/clip-search.mjs [seed] [tries] [extra corners]
//   seed 7, 30000 tries, up to 8 corners   -> the first pair listed is "one" in tests/clip-failures.mjs
//   seed 11, 200000 tries, triangles only (extra corners 1) -> the second pair listed is "three"
// Only triangles are always simple outlines, so the pairs used elsewhere are triangles.
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const { prepareArea, coverShare } = await import(pathToFileURL(resolve(root, "src/studio/takeoffAreaOverlap.ts")).href);

let seed = Number(process.argv[2] ?? 1);
const rand = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const grid = (n) => Math.floor(rand() * n);
const jitter = () => (rand() < 0.5 ? 0 : (rand() - 0.5) * 2e-9 * (rand() < 0.5 ? 1 : 1e4));
const polygon = (corners, span) => Array.from({ length: corners }, () => ({ x: grid(span) * 10 + jitter(), y: grid(span) * 10 + jitter() }));

const tries = Number(process.argv[3] ?? 20000), extra = Number(process.argv[4] ?? 6);
const found = [];
const started = performance.now();
for (let i = 0; i < tries && found.length < 3; i += 1) {
  const a = polygon(3 + grid(extra), 6), b = polygon(3 + grid(extra), 6);
  try { coverShare(prepareArea({ ring: a }), prepareArea({ ring: b })); }
  catch (error) { found.push({ message: String(error.message).slice(0, 90), a: a.map((p) => [p.x, p.y]), b: b.map((p) => [p.x, p.y]) }); }
}
console.log(JSON.stringify({ tries, found: found.length, ms: Math.round(performance.now() - started), examples: found }, null, 1));
