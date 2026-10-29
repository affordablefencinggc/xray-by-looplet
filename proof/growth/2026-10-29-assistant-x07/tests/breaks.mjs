// X-07 deliberate breaks. Each break is applied to the working tree, the guard runs (the unit test file, or the browser journey with
// --expect-red), and the file is put back with git checkout; the tree is checked clean before and after. Writes tests/breaks.json.
//   node breaks.mjs [--unit-only]
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
const here = import.meta.dirname, root = resolve(here, "..", "..", "..", ".."), journey = "proof/growth/2026-10-29-assistant-x07/browser/x07-layout-changes.mjs";
const git = (...a) => spawnSync("git", a, { cwd: root, encoding: "utf8" });
const clean = () => { const s = git("status", "--porcelain", "--", "src").stdout.trim(); if (s) throw Error("tree not clean: " + s); };
const edit = (file, old, neu) => { const t = readFileSync(join(root, file), "utf8"); if (t.split(old).length !== 2) throw Error("pattern not found once in " + file + ": " + old.slice(0, 70)); writeFileSync(join(root, file), t.replace(old, neu)); };
const R = "src/studio/architect/layoutDiff.ts", A = "src/studio/architect/ArchitectAi.tsx";
const breaks = [
  { kind: "browser", tag: "no-overlay", what: "the review pane shows no changes overlay (the code before this row)", file: A, old: "            {changes && (\n", neu: "            {false && changes && (\n" },
  { kind: "browser", tag: "match-by-id", what: "walls are matched by id, so every wall of a layout proposal reads as removed and added", file: R, old: "const match = before.find((c) => !used.has(c.id) && sameWall(c, w));", neu: "const match = before.find((c) => !used.has(c.id) && c.id === w.id);" },
  { kind: "browser", tag: "removals-not-drawn", what: "removed elements are not drawn in the overlay", file: R, old: "if (item.id && removed.has(item.id) && item.kind !== \"text\")", neu: "if (false)" },
  { kind: "unit", what: "walls are matched by id", file: R, old: "const match = before.find((c) => !used.has(c.id) && sameWall(c, w));", neu: "const match = before.find((c) => !used.has(c.id) && c.id === w.id);" },
  { kind: "unit", what: "a reversed wall is not the same wall", file: R, old: " || (near(x.a, y.b) && near(x.b, y.a))", neu: "" },
  { kind: "unit", what: "openings are matched without their size", file: R, old: "&& Math.abs(c.width - o.width) <= TOLERANCE_MM ", neu: "" },
  { kind: "unit", what: "removed elements are not drawn", file: R, old: "if (item.id && removed.has(item.id) && item.kind !== \"text\")", neu: "if (false)" },
  { kind: "unit", what: "added elements are not marked green", file: R, old: "!item.id || !added.has(item.id) ? item", neu: "true ? item" },
  { kind: "unit", what: "the overlay is not in the review pane", file: A, old: "            {changes && (\n", neu: "            {false && changes && (\n" },
];
const unitOnly = process.argv.includes("--unit-only");
const results = [];
clean();
for (const b of breaks) {
  if (unitOnly && b.kind === "browser") continue;
  clean();
  try {
    edit(b.file, b.old, b.neu);
    const r = b.kind === "unit"
      ? spawnSync(process.execPath, ["--experimental-strip-types", "--test", "src/studio/architect/layoutDiff.test.ts"], { cwd: root, encoding: "utf8" })
      : spawnSync(process.execPath, [journey, "--expect-red", "--tag=" + b.tag], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26, timeout: 1500000 });
    const out = (r.stdout ?? "") + (r.stderr ?? "");
    const red = b.kind === "unit" ? r.status !== 0 : r.status === 0;
    const said = b.kind === "unit" ? (out.match(/^\u2716 (?!failing tests)(.+?) \(\d/m)?.[1] ?? "") : out.trim().split("\n").at(-1).slice(0, 500);
    results.push({ kind: b.kind, tag: b.tag ?? null, file: b.file, what: b.what, red, said });
    console.log((red ? "RED " : "NOT RED ") + b.kind + " " + (b.tag ?? "") + " " + b.what + " -> " + said.slice(0, 300));
  } finally { git("checkout", "--", b.file); }
  clean();
}
writeFileSync(join(here, unitOnly ? "breaks-unit.json" : "breaks.json"), JSON.stringify({ tip: git("rev-parse", "HEAD").stdout.trim(), results, summary: { breaks: results.length, red: results.filter((r) => r.red).length } }, null, 2) + "\n");
console.log(JSON.stringify({ breaks: results.length, red: results.filter((r) => r.red).length, notRed: results.filter((r) => !r.red).map((r) => r.what) }));
