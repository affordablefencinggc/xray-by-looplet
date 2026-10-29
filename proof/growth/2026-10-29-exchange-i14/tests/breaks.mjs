// I-14 deliberate breaks. Each break is applied to the working tree, the guard runs (the unit test file, or the browser journey with
// --expect-red), and the file is put back with git checkout; the tree is checked clean before and after. Writes tests/breaks.json.
//   node breaks.mjs [--unit-only]
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
const here = import.meta.dirname, root = resolve(here, "..", "..", "..", ".."), journey = "proof/growth/2026-10-29-exchange-i14/browser/i14-conversion-reports.mjs";
const git = (...a) => spawnSync("git", a, { cwd: root, encoding: "utf8" });
const clean = () => { const s = git("status", "--porcelain", "--", "src").stdout.trim(); if (s) throw Error("tree not clean: " + s); };
const edit = (file, old, neu) => { const t = readFileSync(join(root, file), "utf8"); if (t.split(old).length !== 2) throw Error("pattern not found once in " + file + ": " + old.slice(0, 70)); writeFileSync(join(root, file), t.replace(old, neu)); };
const R = "src/studio/architect/conversionReport.ts", D = "src/studio/architect/ConversionReportDetails.tsx", X = "src/studio/architect/ArchitectCadExchange.tsx", S = "src/studio/architect/ArchitectSheets.tsx";
const breaks = [
  { kind: "browser", tag: "no-report", what: "the report component renders nothing", file: D, old: "readonly ConversionReport[] }) {\n", neu: "readonly ConversionReport[] }) {\n  if (reports) return null; // DELIBERATE BREAK (red run)\n" },
  { kind: "browser", tag: "silent-room-loss", what: "the IFC report stops counting room tags as lost", file: R, old: 'entry("rooms", p.roomTags.length,', neu: 'entry("rooms", 0,' },
  { kind: "browser", tag: "no-pdf-characters", what: "the PDF report no longer detects characters the font cannot draw", file: R, old: 'const unprintable = [...texts].filter((t) => printable(t) !== t.normalize("NFC"));', neu: "const unprintable: string[] = []; // DELIBERATE BREAK (red run)" },
  { kind: "browser", tag: "no-ifc-notice", what: "Export IFC no longer names the losses afterwards", file: X, old: 'writeNotice(scope, afterExport("architect-design.ifc", lossSummary(ifcReport(project))));', neu: "/* DELIBERATE BREAK (red run) */" },
  { kind: "unit", what: "the IFC report stops counting room tags as lost", file: R, old: 'entry("rooms", p.roomTags.length,', neu: 'entry("rooms", 0,' },
  { kind: "unit", what: "door hinge and swing are no longer reported lost in IFC", file: R, old: 'entry("door-operation", doors(p),', neu: 'entry("door-operation", 0,' },
  { kind: "unit", what: "status, rates and demolition intent are no longer detected", file: R, old: "const statused = [...p.walls, ...p.openings, ...p.slabs, ...p.roofs].filter((e) => e.lifecycle).length;", neu: "const statused = 0;" },
  { kind: "unit", what: "the IFC report claims to keep a wall it does not write", file: R, old: 'entry("walls", p.walls.length,', neu: 'entry("walls", p.walls.length + 1,' },
  { kind: "unit", what: "the section line is not counted among the dashed lines in DXF", file: R, old: "const dashed = p.grids.length + 1;", neu: "const dashed = p.grids.length;" },
  { kind: "unit", what: "the DWG report keeps the embedded design (it does not)", file: R, old: '    lost: [\n      entry("editable-design", null, "the editable X-Ray design", "the translator', neu: '    lost: [\n      entry("embedded-design-kept", null, "the editable X-Ray design", "the translator' },
  { kind: "unit", what: "the PDF report no longer detects characters the font cannot draw", file: R, old: 'const unprintable = [...texts].filter((t) => printable(t) !== t.normalize("NFC"));', neu: "const unprintable: string[] = [];" },
  { kind: "unit", what: "a level with no plan on the sheet is not reported", file: R, old: "const missing = p.levels.filter((l) => !planned.has(l.id) &&", neu: "const missing = p.levels.filter((l) => false &&" },
  { kind: "unit", what: "drawing cut off by a viewport frame is not reported", file: R, old: "clipped.add(item.id ?? \"item-\" + index);", neu: "void index;" },
  { kind: "unit", what: "the IFC export notice is removed", file: X, old: 'writeNotice(scope, afterExport("architect-design.ifc", lossSummary(ifcReport(project))));', neu: "" },
  { kind: "unit", what: "the PDF report is removed from Drawing sheets", file: S, old: '<ConversionReportDetails title="What the PDF keeps and does not carry"', neu: '<ConversionReportDetails title="removed"' },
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
      ? spawnSync(process.execPath, ["--experimental-strip-types", "--test", "src/studio/architect/conversionReport.test.ts"], { cwd: root, encoding: "utf8" })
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
