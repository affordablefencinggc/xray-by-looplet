// I-10 deliberate breaks. Each break is applied to the working tree, the guard runs (the unit test file, or the browser journey with
// --expect-red), and the file is put back with git checkout; the tree is checked clean before and after. Writes tests/breaks.json.
//   node breaks.mjs [--unit-only]
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
const here = import.meta.dirname, root = resolve(here, "..", "..", "..", ".."), journey = "proof/growth/2026-10-29-exchange-i10/browser/i10-referenced-files.mjs";
const git = (...a) => spawnSync("git", a, { cwd: root, encoding: "utf8" });
const clean = () => { const s = git("status", "--porcelain", "--", "src").stdout.trim(); if (s) throw Error("tree not clean: " + s); };
const edit = (file, old, neu) => { const t = readFileSync(join(root, file), "utf8"); if (t.split(old).length !== 2) throw Error("pattern not found once in " + file + ": " + old.slice(0, 70)); writeFileSync(join(root, file), t.replace(old, neu)); };
const R = "src/studio/referencedFiles.ts", B = "src/studio/ProjectBackups.tsx";
const breaks = [
  { kind: "browser", tag: "not-mounted", what: "the Backups dialog does not show the referenced files", file: B, old: "      <ReferencedFiles job={job} report={referenceReport} onCheck={() => void recheck(job.id)} />\n", neu: "" },
  { kind: "browser", tag: "no-precheck", what: "saving a backup does not check the referenced files first (the code before this row)", file: B, old: "      if (report.missing.length) throw Error(missingFilesSentence(report));\n", neu: "" },
  { kind: "browser", tag: "missing-as-present", what: "a missing original is reported as stored", file: R, old: "status = !content ? \"missing\"\n", neu: "status = !content ? \"present\"\n" },
  { kind: "unit", what: "a missing original is reported as stored", file: R, old: "status = !content ? \"missing\"\n", neu: "status = !content ? \"present\"\n" },
  { kind: "unit", what: "sample drawings are counted as project files", file: R, old: "job.documents.filter((d) => d.source !== \"sample\")", neu: "job.documents" },
  { kind: "unit", what: "stored bytes that no longer match are accepted", file: R, old: "|| (doc.sha256 !== null && content.sha256 !== doc.sha256) ", neu: "" },
  { kind: "unit", what: "photos are not checked", file: R, old: "  for (const photo of job.photos) {", neu: "  for (const photo of [] as FencingJob[\"photos\"]) {" },
  { kind: "unit", what: "measured runs are not named as dependants", file: R, old: "    runs > 0 && plural(runs, \"measured run\"),\n    gates > 0", neu: "    gates > 0" },
  { kind: "unit", what: "the drawing register is not named as a dependant", file: R, old: "    ...register,\n", neu: "" },
  { kind: "unit", what: "a store that cannot be read counts as present", file: R, old: "    } catch { status = \"unreadable\"; }\n    entries.push({ kind: \"plan\"", neu: "    } catch { status = \"present\"; }\n    entries.push({ kind: \"plan\"" },
  { kind: "unit", what: "the refusal names only the first missing file", file: R, old: "cannot be used: ${report.missing.map(problem).join(\"; \")}. Nothing was saved.", neu: "cannot be used: ${problem(report.missing[0])}. Nothing was saved." },
  { kind: "unit", what: "saving a backup does not check the referenced files first", file: B, old: "      if (report.missing.length) throw Error(missingFilesSentence(report));\n", neu: "" },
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
      ? spawnSync(process.execPath, ["--experimental-strip-types", "--test", "src/studio/referencedFiles.test.ts"], { cwd: root, encoding: "utf8" })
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
