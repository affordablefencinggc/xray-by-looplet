// The polyline and spline editor in the right-hand inspector, and the free-dimension rule for issues and the delta: deliberate breaks. Break one thing at a time in the curve finder, the editor, the inspector's
// wiring, the old mount, what an issue freezes and the delta's free-dimension comparison; run the suites that carry the tests, record which tests go red.
// Usage: node proof/growth/2026-10-30-inspector-curves/tests/red-mutations.mjs [out.json]      (--check only verifies that every mutation matches exactly once)
// Every mutation must match its target text exactly once and turn at least one test red. The files are put back from their own bytes afterwards.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const A = "src/studio/architect/";
const suites = [A + "inspectorCurves.test.ts", A + "issueSnapshots.test.ts", A + "issuedDrawing.test.ts", A + "annotationDelta.test.ts", A + "editorWorkspace.scope.test.ts", A + "draftingCurves.test.ts"];
const DC = A + "draftingCurves.ts", DE = A + "DraftingEditor.tsx", DS = A + "draftingEditor.css", DI = A + "DraftingInspector.tsx", AI = A + "ArchitectInspector.tsx", IH = A + "issueHistory.ts", AD = A + "annotationDelta.ts";
/** The refusal's line in the editor and the end of its section: the break that puts the refusal under the list takes the line from the top and puts it at the end (two places, so an edit and not one text). */
const MESSAGE_LINE = "      {message && message.revision === project.revision && <p role=\"alert\" className=\"arch-drafting-message\">{message.text}</p>}\n", SECTION_END = "    </section>\n  );\n}";
const messageAfterTheList = (text) => {
  if (text.split(MESSAGE_LINE).length !== 2 || text.split(SECTION_END).length !== 2) throw new Error("the message line and the end of the section must each match exactly once");
  return text.replace(MESSAGE_LINE, "").replace(SECTION_END, MESSAGE_LINE + SECTION_END);
};
/** Apply one break to a file's text: a text replaced exactly once, or an edit function that must change the text. */
function applyBreak(m, text) {
  if (m.edit) { const out = m.edit(text); if (out === text) throw new Error(`${m.name}: the edit changed nothing`); return out; }
  const count = text.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  return text.replace(m.from, () => m.to);
}

const mutations = [
  // finding the curve
  { name: "a polyline is not found by its id", file: DC, from: "  if (polyline) return { kind: \"polyline\", heading: \"Polyline\", object: polyline };\n", to: "" },
  { name: "a spline is headed Polyline", file: DC, from: "kind: \"spline\", heading: \"Spline\"", to: "kind: \"spline\", heading: \"Polyline\"" },
  { name: "a spline is not found by its id", file: DC, from: "  return spline ? { kind: \"spline\", heading: \"Spline\", object: spline } : null;", to: "  return null;" },
  // the editor
  { name: "the editor draws a heading of its own again", file: DE, from: "data-kind={noun}>\n", to: "data-kind={noun}>\n      <h3>{poly ? \"Polyline\" : \"Spline\"}</h3>\n" },
  { name: "the Closed box is never ticked", file: DE, from: "checked={poly.closed}", to: "checked={false}" },
  { name: "the editor lists every point, not forty at a time", file: DE, from: "const PAGE = 40;", to: "const PAGE = 40000;" },
  { name: "the Remove button is not disabled while the design is blocked", file: DE, from: "<button type=\"button\" disabled={disabled} aria-label={`Remove ${label}`} onClick={onRemove}>Remove</button>", to: "<button type=\"button\" aria-label={`Remove ${label}`} onClick={onRemove}>Remove</button>" },
  { name: "the refusal comes after the list of points", file: DE, edit: messageAfterTheList },
  { name: "the refusal does not stick to the top of the inspector's scroll", file: DS, from: "  position: sticky;\n  top: 0;\n  z-index: 2;\n", to: "" },
  { name: "a point's two fields are stacked again", file: DS, from: "  display: grid;\n  grid-template-columns: 1fr 1fr;\n  align-items: end;\n", to: "  display: flex;\n  flex-wrap: wrap;\n  align-items: end;\n" },
  { name: "a point's name does not take the first row", file: DS, from: "  grid-column: 1 / -1;\n", to: "  grid-column: auto;\n" },
  { name: "the tolerance's limits are not said", file: DE, from: "Tolerance mm ({MIN_SPLINE_TOLERANCE} to {MAX_SPLINE_TOLERANCE})", to: "Tolerance mm" },
  { name: "the editor shows something for a wall", file: DE, from: "  if (!poly && !spline) return null;", to: "  if (!poly && !spline && !selected) return null;" },
  // the inspector and the old mount
  { name: "the inspector does not mount the editor", file: AI, from: "      {curve && <DraftingEditor project={p} selected={selected} onChange={onChange} />}\n", to: "" },
  { name: "the inspector does not name the curve", file: AI, from: "(curve?.heading ?? room?.name ?? \"Design settings\")", to: "(room?.name ?? \"Design settings\")" },
  { name: "a curve has no revision line and no delete button", file: AI, from: "?? freeDimension ?? arc ?? curve?.object;", to: "?? freeDimension ?? arc;" },
  { name: "the old mount in the drawing column shows a section again", file: DI, from: "  return null;\n}", to: "  return <section />;\n}" },
  // what an issue freezes
  { name: "a design with no free dimensions stores no list", file: IH, from: "    freeDimensions: structuredClone(project.freeDimensions ?? []),\n", to: "    ...(project.freeDimensions?.length ? { freeDimensions: structuredClone(project.freeDimensions) } : {}),\n" },
  { name: "the free-dimension list is stored by reference, not as a copy", file: IH, from: "freeDimensions: structuredClone(project.freeDimensions ?? []),", to: "freeDimensions: (project.freeDimensions ?? [])," },
  // the delta
  { name: "free dimensions are not compared", file: AD, from: "splines: 'Spline', freeDimensions: 'Free dimension',", to: "splines: 'Spline'," },
  { name: "an issue's missing free-dimension list is read as empty", file: AD, from: "(key === 'freeDimensions' && 'schema' in source)", to: "key === 'freeDimensions'" },
  { name: "the live design's absent free-dimension list is read as not recorded", file: AD, from: "(key === 'freeDimensions' && 'schema' in source)", to: "false" },
  { name: "the not-recorded line does not name the revision", file: AD, from: "notRecorded.push(`Rev ${source.designRevision}`)", to: "notRecorded.push('an issue')" },
  { name: "the not-recorded line is not said", file: AD, from: "  if (notRecorded.length) unavailable.push(`Free dimensions were not recorded in ${[...new Set(notRecorded)].join(' and ')}`);\n", to: "" },
  { name: "two issues of the same revision are named twice", file: AD, from: "[...new Set(notRecorded)].join(' and ')", to: "notRecorded.join(' and ')" },
  { name: "the revision that did record the list is named too", file: AD, from: "if (!Array.isArray(list) && !('schema' in source)) notRecorded", to: "if (!('schema' in source)) notRecorded" },
  { name: "an added free dimension is listed field by field", file: AD, from: "  if (key === 'freeDimensions') return [", to: "  if (false) return [" },
  { name: "a free dimension's length is read from its x only", file: AD, from: "Math.round(Math.hypot(item.b[0] - item.a[0], item.b[1] - item.a[1]))", to: "Math.round(Math.abs(item.b[0] - item.a[0]))" },
];

if (process.argv.includes("--check")) {
  for (const m of mutations) {
    try { applyBreak(m, fs.readFileSync(path.join(root, m.file), "utf8")); console.log(`ok    ${m.name}`); } catch (error) { console.log(`FAIL  ${error.message}`); process.exitCode = 1; }
  }
  process.exit();
}

function runSuites() {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", ...suites], { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  const out = `${r.stdout}\n${r.stderr}`;
  const failed = [...new Set([...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((m) => m[1]))];
  return { pass: Number((out.match(/^# pass (\d+)/m) ?? [])[1] ?? NaN), fail: Number((out.match(/^# fail (\d+)/m) ?? [])[1] ?? NaN), failed };
}

const baseline = runSuites();
console.log(`baseline: pass ${baseline.pass}, fail ${baseline.fail}`);
if (baseline.fail !== 0) throw new Error("the suites must be green before the red runs");
const results = [];
let allRed = true;
for (const m of mutations) {
  const file = path.join(root, m.file), bytes = fs.readFileSync(file), text = bytes.toString("utf8");
  const broken = applyBreak(m, text);
  try {
    fs.writeFileSync(file, broken);
    const run = runSuites();
    results.push({ mutation: m.name, file: m.file, ...run });
    console.log(`${run.failed.length > 0 ? "RED  " : "GREEN (not caught!) "}${m.name}: ${run.failed.length} tests failing`);
    for (const f of run.failed) console.log(`      - ${f.slice(0, 150)}`);
    if (!run.failed.length) allRed = false;
  } finally {
    fs.writeFileSync(file, bytes);
  }
}
const after = runSuites();
console.log(`restored: pass ${after.pass}, fail ${after.fail}`);
if (after.fail !== 0) throw new Error("the suites are not green after the files were put back");
const outFile = process.argv[2];
if (outFile) fs.writeFileSync(path.join(root, outFile), JSON.stringify({ baseline, mutations: results, restored: after, allRed }, null, 2) + "\n");
console.log(allRed ? `all ${mutations.length} mutations were caught` : "SOME MUTATIONS WERE NOT CAUGHT");
process.exitCode = allRed ? 0 : 1;
