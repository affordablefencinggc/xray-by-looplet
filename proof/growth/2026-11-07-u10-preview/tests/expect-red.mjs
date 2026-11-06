// H0, "break the fix on purpose and watch the new test go red" for the U-10 bulk previews: puts ONE deliberate break at a time into the source, runs the two suites (bulkActionPreviews.test.ts and bulkPreviewMounts.test.ts),
// records which tests failed, and puts the files back byte for byte (the SHA-256 of each restored file is compared with the one taken before). A break that no test notices is reported and fails the run.
//
//   node expect-red.mjs            writes red-mutations.json and red-mutations.txt next to this file
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const A = "src/studio/architect/";
const MODULE = A + "bulkActionPreviews.ts", COMPONENT = A + "BulkActionPreview.tsx", LAYERS = A + "LayerPanel.tsx";
const SUITES = [A + "bulkActionPreviews.test.ts", A + "bulkPreviewMounts.test.ts"];
const BREAKS = [
  // Move selection.
  { file: MODULE, from: "listed = new Set(result.items.map((i) => i.id));", to: "listed = new Set<string>();", what: "move: every selected object is counted as listed, so nothing is said to stay and what follows a wall is listed twice" },
  { file: MODULE, from: "now.get(id) !== layer && !listed.has(id))", to: "now.get(id) !== layer && false)", what: "move: what hangs on a wall and follows it to the layer is not listed" },
  { file: MODULE, from: "title: `Move ${objects} to layer \"${name}\"`", to: "title: `Move to layer \"${name}\"`", what: "move: the title does not say how many objects" },
  { file: MODULE, from: "done: `${objects} moved to layer \"${name}\".`", to: "done: `moved to layer \"${name}\".`", what: "move: the sentence said afterwards loses its count" },
  { file: MODULE, from: "draft: result.refusal ? null : result.draft, selectAfter: null,", to: "draft: result.draft, selectAfter: null,", what: "move: a draft the design refuses is handed to Apply" },
  { file: MODULE, from: "const notes = stays.length ? [", to: "const notes = false ? [", what: "move: the objects that stay are not mentioned" },
  { file: MODULE, from: "items: [...result.items.map((a) => itemOf(p, a)), ...followers]", to: "items: result.items.map((a) => itemOf(p, a))", what: "move: the followers are left out of the list" },
  { file: MODULE, from: "const circle = p.circles.find((e) => e.id === id); if (circle) return", to: "const circle = p.circles.find((e) => e.id === id); if (circle && false) return", what: "a circle is named by its kind only" },
  { file: MODULE, from: "if (dimension) return", to: "if (dimension && false) return", what: "a dimension is named by its kind only" },
  { file: MODULE, from: "const free = (p.freeDimensions ?? []).find((e) => e.id === id); if (free) return", to: "const free = (p.freeDimensions ?? []).find((e) => e.id === id); if (free && false) return", what: "a free dimension is named by its kind only" },
  { file: MODULE, from: "return { title, applyLabel, done: \"\", items: [], notes: [], refusal: describeDesignError(error, design), draft: null, selectAfter: null };", to: "return { title, applyLabel, done: \"\", items: [], notes: [], refusal: \"The design would not accept this.\", draft: null, selectAfter: null };", what: "a refusal is not the design's own sentence" },
  // Make block.
  { file: MODULE, from: "detail: `added to this design's blocks: ${shapes(n)}, base point", to: "detail: `added to blocks: ${shapes(n)}, base point", what: "make block: the block item does not say it is added to the design's blocks" },
  { file: MODULE, from: "{ id: a.id, label: a.label, detail: \"added at the base point\" } : itemOf(p, a)", to: "itemOf(p, a) : itemOf(p, a)", what: "make block: the instance is not said to be added at the base point" },
  { file: MODULE, from: "const notes = input.keepOriginals\n", to: "const notes = !input.keepOriginals\n", what: "make block: the note about the original shapes is the wrong way round" },
  { file: MODULE, from: "selectAfter: made.instanceId ? [made.instanceId] : null,", to: "selectAfter: null,", what: "make block: the instance is not selected afterwards" },
  { file: MODULE, from: "items: [block, ...rest]", to: "items: rest", what: "make block: the block itself is not listed" },
  { file: MODULE, from: "notes, refusal: null, draft: made.project,", to: "notes, refusal: null, draft: null,", what: "make block: there is no draft to apply" },
  { file: MODULE, from: "tags.length === 1 ? `attribute ${tags[0]}`", to: "tags.length === 1 ? `attributes ${tags[0]}`", what: "one attribute is worded as several" },
  // Redefine.
  { file: MODULE, from: "items: [block, ...instanceItems, ...taken]", to: "items: [block, ...taken]", what: "redefine: the instances that will change are not listed" },
  { file: MODULE, from: "!(tag in (nextInstances.get(i.id)?.values ?? {})));", to: "false);", what: "redefine: a value an instance loses is not said" },
  { file: MODULE, from: "instances.length === 0\n        ? \"No instance of the block is in the design yet.\"", to: "false\n        ? \"No instance of the block is in the design yet.\"", what: "redefine: a block with no instance is not said to have none" },
  { file: MODULE, from: "selectAfter: instances.map((i) => i.id), instanceIds:", to: "selectAfter: null, instanceIds:", what: "redefine: the instances are not selected afterwards" },
  { file: MODULE, from: "${oldTags.join(\"|\") === newTags.join(\"|\") ? \"\" :", to: "${true ? \"\" :", what: "redefine: the attributes the block had are not said" },
  { file: MODULE, from: "a.effect === \"removed\" && !instanceIds.has(a.id)", to: "false && !instanceIds.has(a.id)", what: "redefine: the shapes taken out of the drawing are not listed" },
  // The component and the panels.
  { file: COMPONENT, from: "useEffect(() => setValue(null), [resetKey]);", to: "useEffect(() => {}, [resetKey]);", what: "a pending action stays when the design or the selection changes" },
  { file: COMPONENT, from: "refusal={preview.refusal}", to: "refusal={null}", what: "the preview does not show the design's refusal" },
  { file: LAYERS, from: "else setPendingMove(to);", to: "else run(`${word(moved)} moved to layer \"${layerName}\".`, () => moveSelectionToLayer(project, selection, to).draft);", what: "Layers panel: Move selection applies at once again" },
];

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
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
    const failed = [...output.matchAll(/^\u2716 (.+?) \(\d[\d.]*ms\)$/gm)].map((m) => m[1]).filter((name, i, all) => all.indexOf(name) === i);
    const tests = Number(/^\u2139 tests (\d+)/m.exec(output)?.[1] ?? NaN), failures = Number(/^\u2139 fail (\d+)/m.exec(output)?.[1] ?? NaN);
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
