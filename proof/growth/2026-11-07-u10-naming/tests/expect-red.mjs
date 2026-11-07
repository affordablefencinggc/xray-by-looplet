// H0, "break the fix on purpose and watch the new test go red" for the U-10 naming of the batch previews: puts ONE deliberate break at a time into the source, runs the three suites (affectedNames.test.ts,
// bulkActionPreviews.test.ts, bulkPreviewMounts.test.ts), records which tests failed, and puts the files back byte for byte (the SHA-256 of each restored file is compared with the one taken before). A break that no test
// notices is reported and fails the run.
//
//   node expect-red.mjs            writes red-mutations.json and red-mutations.txt next to this file
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const A = "src/studio/architect/";
const NAMES = A + "affectedNames.ts", MULTI = A + "MultiSelectionPanel.tsx", TRANSFORM = A + "TransformPanel.tsx", BULK = A + "bulkActionPreviews.ts";
const SUITES = [A + "affectedNames.test.ts", A + "bulkActionPreviews.test.ts", A + "bulkPreviewMounts.test.ts"];
const BREAKS = [
  // placedLabel: one kind at a time goes back to being named by its kind only.
  { file: NAMES, from: "if (circle) return", to: "if (circle && false) return", what: "a reference circle is named by its kind only" },
  { file: NAMES, from: "if (arc) return", to: "if (arc && false) return", what: "a curve is named by its kind only" },
  { file: NAMES, from: "if (line) return", to: "if (line && false) return", what: "a reference line is named by its kind only" },
  { file: NAMES, from: "if (polyline) return", to: "if (polyline && false) return", what: "a polyline is named by its kind only" },
  { file: NAMES, from: "if (spline) return", to: "if (spline && false) return", what: "a spline is named by its kind only" },
  { file: NAMES, from: "if (dimension) return", to: "if (dimension && false) return", what: "a dimension is named by its kind only" },
  { file: NAMES, from: "if (free) return", to: "if (free && false) return", what: "a free dimension is named by its kind only" },
  { file: NAMES, from: "if (instance) return", to: "if (instance && false) return", what: "a block instance is named by its block only (two instances read the same)" },
  { file: NAMES, from: "if (note) return", to: "if (note && false) return", what: "a note is named by its words only (two notes with the same words read the same)" },
  // placedLabel: the facts inside a name.
  { file: NAMES, from: "of ${p.walls.find((w) => w.id === dimension.wallId)?.name ?? \"a wall\"}, offset", to: "of a wall, offset", what: "a dimension does not name its wall" },
  { file: NAMES, from: "}, offset ${shown(dimension.offset)}`", to: "}`", what: "a dimension does not say its offset (two on one wall read the same)" },
  { file: NAMES, from: "${kind()} at ${at(circle.center)}, radius ${shown(circle.radius)}", to: "${kind()} at ${at(circle.center)}", what: "a circle does not say its radius" },
  { file: NAMES, from: "count(polyline.points.length, \"point\", \"points\")", to: "count(polyline.points.length, \"points\", \"point\")", what: "a polyline's point count is worded the wrong way round" },
  { file: NAMES, from: "${kind()} at ${at(note.point)}", to: "${kind()} at ${at(note.point.map((v) => v + 1))}", what: "a note is named at a place a millimetre off" },
  // namePreview.
  { file: NAMES, from: "item.effect === \"added\" ? preview.draft : p, item.id", to: "p, item.id", what: "naming: an object the change adds is named in the design that does not have it yet" },
  { file: NAMES, from: "item.effect === \"added\" ? preview.draft : p, item.id", to: "preview.draft, item.id", what: "naming: an object the change removes is named in the draft that no longer has it" },
  { file: NAMES, from: "({ ...item, label: placedLabel(item.effect === \"added\" ? preview.draft : p, item.id) })", to: "({ ...item })", what: "naming: the items keep the label they came with" },
  { file: NAMES, from: "preview.items.map((item) =>", to: "preview.items.map((item, i) => i > 0 ? item : ", what: "naming: only the first item is named" },
  { file: NAMES, from: "({ ...item, label: placedLabel(item.effect === \"added\" ? preview.draft : p, item.id) })", to: "({ ...item, detail: \"\", label: placedLabel(item.effect === \"added\" ? preview.draft : p, item.id) })", what: "naming: the detail of each item is lost" },
  { file: NAMES, from: "return { ...preview, items:", to: "return { items:", what: "naming: the refusal, the notes and the draft are dropped" },
  { file: NAMES, from: "return { ...preview, items:", to: "return { ...preview, draft: structuredClone(preview.draft), items:", what: "naming: the draft Apply commits is a copy, not the preview's own" },
  // The panels.
  { file: MULTI, from: "namePreview(project, pending.type === \"delete\"", to: "(project, pending.type === \"delete\"", what: "batch edit and batch delete: the panel lists the objects under their kind again" },
  { file: TRANSFORM, from: "namePreview(project, previewDraft(project, result.draft, result.notes))", to: "previewDraft(project, result.draft, result.notes)", what: "Move, Rotate, Scale and Copy: the panel lists the objects under their kind again" },
  { file: BULK, from: "a.effect === \"added\" ? a.label : placedLabel(before, a.id)", to: "a.label", what: "Layers and Blocks previews: the objects they change are listed under their kind again" },
];

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const cross = String.fromCharCode(0x2716), info = String.fromCharCode(0x2139);
const failedRe = new RegExp("^" + cross + " (.+?) \\(\\d[\\d.]*ms\\)$", "gm");
const results = [];
let uncaught = 0;
for (const b of BREAKS) {
  // A break is one edit, or two (`also`) where the same rule is refused in two places with the same sentence.
  const edits = [b, ...(b.also ? [b.also] : [])];
  const files = [...new Set(edits.map((e) => e.file))].map((file) => { const path = join(repoRoot, file), bytes = readFileSync(path); return { file, path, bytes, before: sha(bytes), text: bytes.toString("utf8") }; });
  for (const e of edits) {
    const f = files.find((x) => x.file === e.file), count = f.text.split(e.from).length - 1;
    if (count !== 1) throw new Error(`${b.what}: the break must match exactly once in ${e.file}, found ${count}`);
    f.text = f.text.replace(e.from, () => e.to);
  }
  try {
    for (const f of files) writeFileSync(f.path, f.text);
    const run = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "--test", ...SUITES], { cwd: repoRoot, encoding: "utf8", timeout: 240000 });
    const output = (run.stdout ?? "") + (run.stderr ?? "");
    const failed = [...output.matchAll(failedRe)].map((m) => m[1]).filter((name, i, all) => all.indexOf(name) === i);
    const tests = Number(new RegExp("^" + info + " tests (\\d+)", "m").exec(output)?.[1] ?? NaN), failures = Number(new RegExp("^" + info + " fail (\\d+)", "m").exec(output)?.[1] ?? NaN);
    results.push({ what: b.what, files: files.map((f) => f.file), exit: run.status, tests, failures, failed });
    if (run.status === 0 || !failed.length) uncaught++;
    console.log(`${run.status !== 0 && failed.length ? "RED  " : "GREEN (not caught!) "}${b.what}: ${failures}/${tests} tests failed`);
    for (const name of failed) console.log(`       - ${name.slice(0, 150)}`);
  } finally {
    for (const f of files) {
      writeFileSync(f.path, f.bytes);
      if (sha(readFileSync(f.path)) !== f.before) throw new Error(`${f.file} was not restored byte for byte`);
    }
  }
}
writeFileSync(join(import.meta.dirname, "red-mutations.json"), JSON.stringify({ suites: SUITES, mutations: results, uncaught }, null, 2) + "\n");
writeFileSync(join(import.meta.dirname, "red-mutations.txt"), results.map((r) => `${r.failures > 0 ? "RED   " : "GREEN "}${r.what}: ${r.failures}/${r.tests} failed\n${r.failed.map((n) => "       - " + n.slice(0, 150)).join("\n")}`).join("\n") + "\n" + (uncaught ? `${uncaught} break(s) NOT caught` : `all ${BREAKS.length} breaks were caught; every file restored byte for byte`) + "\n");
console.log(uncaught ? `${uncaught} break(s) NOT caught` : `all ${BREAKS.length} breaks were caught; every file restored byte for byte`);
process.exitCode = uncaught ? 1 : 0;
