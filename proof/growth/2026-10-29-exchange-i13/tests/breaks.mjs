// I-13 deliberate breaks. Each break is applied to the working tree, the guard runs (the unit test file, or the browser journey with
// --expect-red), and the file is put back with git checkout; the tree is checked clean before and after. Writes tests/breaks.json.
//   node breaks.mjs [--unit-only]
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
const here = import.meta.dirname, root = resolve(here, "..", "..", "..", ".."), journey = "proof/growth/2026-10-29-exchange-i13/browser/i13-import-preview.mjs";
const git = (...a) => spawnSync("git", a, { cwd: root, encoding: "utf8" });
const clean = () => { const s = git("status", "--porcelain", "--", "src").stdout.trim(); if (s) throw Error("tree not clean: " + s); };
const edit = (file, old, neu) => { const t = readFileSync(join(root, file), "utf8"); if (t.split(old).length !== 2) throw Error("pattern not found once in " + file + ": " + old.slice(0, 70)); writeFileSync(join(root, file), t.replace(old, neu)); };
const R = "src/studio/architect/importPreview.ts", X = "src/studio/architect/ArchitectCadExchange.tsx", D = "src/studio/architect/useDesignConfirmation.tsx", F = "src/studio/architect/ImportPreviewFigure.tsx";
const breaks = [
  { kind: "browser", tag: "no-preview", what: "the import confirmation carries no preview", file: X, old: "                  <ImportPreviewFigure preview={preview} />,\n", neu: "" },
  { kind: "browser", tag: "dialog-drops-detail", what: "the confirmation dialog does not show the detail it is given", file: D, old: "        {message.detail}\n", neu: "" },
  { kind: "browser", tag: "saves-before-confirm", what: "the import is applied before the person confirms", file: X, old: "              const preview = importPreview(", neu: "              onImport(result); // DELIBERATE BREAK (red run)\n              const preview = importPreview(" },
  { kind: "browser", tag: "busy-after-import", what: "the footer's busy state is cleared only while the revision is unchanged (the old code)", file: X, old: "if (mounted.current) setBusyOperation((current) => (current === scope ? null : current));", neu: "if (operationIsCurrent(scope)) setBusyOperation(null);" },
  { kind: "unit", what: "the preview draws the empty project's default section line and grids", file: R, old: ": referenceItems(p);", neu: ": p.levels.flatMap((l) => primitives(p, l.id, \"plan\"));" },
  { kind: "unit", what: "circles are counted as lines", file: R, old: "held(\"circles\", p.circles.length, \"circle\")", neu: "held(\"circles\", p.lines.length, \"circle\")" },
  { kind: "unit", what: "the extent ignores circle radii", file: R, old: "(i.radius ? [[i.center[0] - i.radius, i.center[1] - i.radius], [i.center[0] + i.radius, i.center[1] + i.radius]] as Point[] : [i.center])", neu: "[i.center]" },
  { kind: "unit", what: "the preview does not say what it replaces", file: R, old: "    replaces: `It replaces the current design (${describe(current)}). Undo remains available.`,", neu: "    replaces: \"\"," },
  { kind: "unit", what: "counts are not put in words", file: R, old: "text: count === 1 ? `1 ${one}` : `${count} ${many}`", neu: "text: `${count} ${many}`" },
  { kind: "unit", what: "the preview changes the current design", file: R, old: "  const p = candidate.project;", neu: "  const p = candidate.project; current.walls.length = 0;" },
  { kind: "unit", what: "the busy state is cleared only while the revision is unchanged", file: X, old: "if (mounted.current) setBusyOperation((current) => (current === scope ? null : current));", neu: "if (operationIsCurrent(scope)) setBusyOperation(null);" },
  { kind: "unit", what: "the dialog does not show the detail", file: D, old: "        {message.detail}\n", neu: "" },
  { kind: "unit", what: "the DWG conversion's own notes are listed as not imported", file: X, old: "importPreview({ ...result, warnings: fileWarnings }, snapshot,", neu: "importPreview(result, snapshot," },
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
      ? spawnSync(process.execPath, ["--experimental-strip-types", "--test", "src/studio/architect/importPreview.test.ts"], { cwd: root, encoding: "utf8" })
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
