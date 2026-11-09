// False-positive sweep: every design record tracked in this repository (any JSON that holds an object with `walls` and `levels` arrays, at any depth up to 6) is loaded through the app's own
// loader and run through the model check, and every "overlapping-wall-solids" finding is printed with the two walls' geometry, so each can be judged by eye.
//   node --experimental-strip-types sweep-existing-designs.mjs   (reads git ls-files from the repository root; writes sweep-existing-designs.json next to it)
import { execFileSync } from "node:child_process";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { validateProject } from "../../../../src/studio/architect/model.ts";
import { checkModel } from "../../../../src/studio/architect/modelCheck.ts";

const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const files = execFileSync("git", ["ls-files", "*.json"], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }).split("\n").filter(Boolean);
const looksLikeDesign = (o) => o && typeof o === "object" && Array.isArray(o.walls) && Array.isArray(o.levels) && o.walls.length > 0 && o.walls.every((w) => w && Array.isArray(w.a) && Array.isArray(w.b));
const found = [];
const walk = (value, path, depth) => {
  if (depth > 6 || !value || typeof value !== "object") return;
  if (looksLikeDesign(value)) { found.push({ path, project: value }); return; }
  for (const [k, v] of Object.entries(Array.isArray(value) ? value.slice(0, 50) : value)) walk(v, `${path}/${k}`, depth + 1);
};
let skippedBig = 0, unreadable = 0;
for (const f of files) {
  const full = join(root, f);
  let size = 0; try { size = statSync(full).size; } catch { continue; }
  if (size > 4_000_000) { skippedBig++; continue; }
  let json; try { json = JSON.parse(readFileSync(full, "utf8")); } catch { unreadable++; continue; }
  walk(json, f, 0);
}
const seen = new Set(), rows = [];
let loaded = 0, refused = 0;
for (const { path, project } of found) {
  const key = JSON.stringify(project.walls);
  if (seen.has(key)) continue; seen.add(key);
  let p; try { p = validateProject(project); loaded++; } catch { refused++; continue; }
  let issues; try { issues = checkModel(p); } catch (e) { rows.push({ path, error: String(e.message ?? e).slice(0, 120) }); continue; }
  const solids = issues.filter((i) => i.code === "overlapping-wall-solids");
  rows.push({ path, walls: p.walls.length, issueCodes: issues.map((i) => i.code), solids: solids.map((i) => ({ elements: i.elements, numbers: i.numbers, message: i.message, geometry: i.elements.map((id) => { const w = p.walls.find((x) => x.id === id); return { id, a: w.a, b: w.b, layers: w.layers.map((l) => l.thickness), lifecycle: w.lifecycle?.status ?? null }; }) })) });
}
const withSolids = rows.filter((r) => r.solids?.length);
console.log(`JSON files scanned ${files.length} (skipped ${skippedBig} over 4 MB, ${unreadable} unreadable); design records found ${found.length}, distinct wall sets ${seen.size}; loaded by the app's loader ${loaded}, refused ${refused}`);
console.log(`designs with any finding: ${rows.filter((r) => r.issueCodes?.length).length}; with the new wall-solids finding: ${withSolids.length}; check errors: ${rows.filter((r) => r.error).length}`);
for (const r of withSolids) { console.log(`\n${r.path} (${r.walls} walls): ${r.solids.length} wall-solids finding(s)`); for (const s of r.solids.slice(0, 6)) console.log(`  ${s.message.slice(0, 230)}\n    ${s.geometry.map((g) => `${g.id} ${JSON.stringify(g.a)}->${JSON.stringify(g.b)} t=${g.layers.join("+")} ${g.lifecycle ?? ""}`).join("  |  ")}`); }
writeFileSync(join(import.meta.dirname, "sweep-existing-designs.json"), JSON.stringify({ schema: "xray.q04-sweep/v1", scanned: files.length, designRecords: found.length, distinct: seen.size, loaded, refused, designsWithAnyFinding: rows.filter((r) => r.issueCodes?.length).length, designsWithWallSolids: withSolids.length, rows: rows.filter((r) => r.issueCodes?.length || r.error) }, null, 1) + "\n");
