// D-12 remaining boundaries: deliberate breaks. Break one thing at a time in the keyboard rule, the references' schema and move-in, what an issue freezes, the re-created callouts, the details and the headline; run the suites that carry the tests.
// Usage: node proof/growth/2026-10-30-d12-boundaries/tests/red-mutations.mjs [out.json]   (--check only verifies that every mutation applies)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const A = "src/studio/architect/";
const SA = A + "sheetCalloutAccess.ts", SH = A + "ArchitectSheets.tsx", CSS = A + "sheetCallouts.css", SCH = A + "sheetReferenceSchema.ts", RU = A + "sheetReferenceRules.ts", UC = A + "useSheetCallouts.ts", EF = A + "editingFeedback.ts", SR = A + "SheetReferences.tsx";
const IH = A + "issueHistory.ts", IC = A + "issuedCallouts.ts", IP = A + "issuedDrawingPdf.ts", DT = A + "sheetDetailTargets.ts", CO = A + "sheetCallouts.ts", CS = "src/studio/consistency.ts";
const suites = ["sheetCalloutAccess", "sheetReferencesInDesign", "issuedCallouts", "sheetDetailTargets", "issueSnapshots", "sheetReferenceRules", "sheetExport", "issuedDrawing", "sheetCalloutSpacing"].map((n) => A + n + ".test.ts").concat(["src/studio/exportLog.test.ts"]);
/** Apply one break to a file's text: a text replaced exactly once, or an edit function that must change the text. */
function applyBreak(m, text) {
  if (m.edit) { const out = m.edit(text); if (out === text) throw new Error(`${m.name}: the edit changed nothing`); return out; }
  const count = text.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  return text.replace(m.from, () => m.to);
}

const mutations = [
  // keyboard access
  { name: "Space does not open a callout", file: SA, from: "key === \"Enter\" || key === \" \"", to: "key === \"Enter\"" },
  { name: "Enter does not open a callout", file: SA, from: "key === \"Enter\" || key === \" \"", to: "key === \" \"" },
  { name: "any letter opens a callout", file: SA, from: "key === \"Enter\" || key === \" \"", to: "key === \"Enter\" || key === \" \" || key === \"a\"" },
  { name: "an unavailable callout is spoken as openable", file: SA, from: "  if (c.state === \"unavailable\") return `${c.label}: cannot be opened (${(c.caption.at(-1) ?? \"target unavailable\").toLowerCase()})`;\n", to: "" },
  { name: "a superseded callout is not spoken as replaced", file: SA, from: "return c.state === \"superseded\" ? `${base} (superseded; this revision has been replaced)` : base;", to: "return base;" },
  { name: "a callout's detail is not spoken", file: SA, from: "${c.detail ? `, ${c.detail}` : \"\"}", to: "" },
  { name: "the sheets panel does not make a bubble focusable", file: SH, from: "                tabIndex={0}\n", to: "" },
  { name: "the sheets panel does not use the key rule", file: SH, from: "if (!activatesCallout(e.key)) return;", to: "if (false) return;" },
  { name: "the focus ring is not drawn", file: CSS, from: "g[data-callout]:focus-visible circle {", to: "g[data-callout]:focus-visible circle-none {" },
  // references in the design
  { name: "a label may be longer than 60 characters", file: SCH, from: "label: z.string().max(60).refine(", to: "label: z.string().refine(" },
  { name: "a blank label is accepted", file: SCH, from: "(s) => s.trim().length > 0", to: "(s) => true" },
  { name: "a reference with an unknown field is accepted", file: SCH, from: "  .strict();\n\nexport function validateSheetReferences", to: "  ;\n\nexport function validateSheetReferences" },
  { name: "a repeated reference id is accepted", file: SCH, from: "  if (new Set(refs.map((r) => r.id)).size !== refs.length) throw Error(\"A cross-sheet reference id is repeated.\");\n", to: "" },
  { name: "a repeated label on one sheet is accepted", file: SCH, from: "    if (seen.has(key)) throw Error(`This sheet already has a reference labelled ${r.label.trim()}.`);\n", to: "" },
  { name: "the move overwrites a design's own list", file: RU, from: "if (project.sheetReferences !== undefined || !storage)", to: "if (!storage)" },
  { name: "the move does not check what it moves", file: RU, from: "    validateSheetReferences(saved.value);\n", to: "" },
  { name: "the move says nothing was moved", file: RU, from: "moved: saved.value.length, problem: null };", to: "moved: 0, problem: null };" },
  { name: "the move rewrites the saved record", file: RU, from: "  if (project.sheetReferences !== undefined || !storage) return { project, moved: 0, problem: null };\n  const saved = readSheetReferences(storage, project.id);", to: "  if (project.sheetReferences !== undefined || !storage) return { project, moved: 0, problem: null };\n  const saved = readSheetReferences(storage, project.id);\n  (storage as Storage).setItem?.(sheetReferencesKey(project.id), \"[]\");" },
  { name: "the callouts do not read the design's references", file: UC, from: "references: project.sheetReferences ?? [],", to: "references: [],", },
  { name: "Undo does not name a change of references", file: EF, from: "return \"change cross-sheet references\";", to: "return \"change design settings\";" },
  { name: "the editor writes the browser-only record again", file: SR, from: "const saved = onChange({ ...structuredClone(project), sheetReferences: next });", to: "localStorage.setItem(\"x\", \"y\"); const saved = onChange({ ...structuredClone(project) });" },
  // what an issue freezes
  { name: "an issue does not freeze the references", file: IH, from: "    ...(project.sheetReferences?.length ? { sheetReferences: structuredClone(project.sheetReferences) } : {}),\n", to: "" },
  { name: "an issue does not freeze the places", file: IH, from: "    ...(project.calloutPlacements?.length ? { calloutPlacements: structuredClone(project.calloutPlacements) } : {}),\n", to: "" },
  { name: "the frozen references are shared with the design, not copied", file: IH, from: "{ sheetReferences: structuredClone(project.sheetReferences) }", to: "{ sheetReferences: project.sheetReferences }" },
  { name: "an issue with no callouts stores the keys", file: IH, from: "...(project.sheetReferences?.length ? {", to: "...(project.sheetReferences ? {" },
  { name: "a re-created issue prints no callouts", file: IC, from: "if (!sheet || !frozen?.sheetReferences?.length) return [];", to: "return [];" },
  { name: "a re-created issue prints no places", file: IC, from: "frozen.calloutPlacements ?? []", to: "[]" },
  { name: "a re-created issue takes the live design's references", file: IC, from: "calloutsForSheet(project, sheetId, frozen.sheetReferences,", to: "calloutsForSheet(project, sheetId, project.sheetReferences ?? [],", },
  { name: "the re-created sheet's PDF ignores the callouts", file: IP, from: "await exportDrawingPdf(model, { callouts: options.callouts })", to: "await exportDrawingPdf(model, {})" },
  // details
  { name: "a detail's name is not in the paper's words", file: DT, from: "${v.view.toUpperCase()} / ", to: "${v.view} / " },
  { name: "a pinned reference finds its detail in the live sheet", file: DT, from: "return frozen.layout.viewports.map((v) => ({ id: v.id, label: viewportLabel(v, levels) }));", to: "return authoredSheets(project).sheets.find((s) => s.id === toSheetId)?.layout.viewports.map((v) => ({ id: v.id, label: viewportLabel(v, levels) })) ?? [];" },
  { name: "a detail that is gone is not noticed", file: RU, from: "  if (!ref.toViewportId) return null;\n", to: "  return null;\n" },
  { name: "the gone detail is not described", file: RU, from: "The detail this points to is no longer on that sheet.", to: "Unavailable." },
  { name: "a reference does not keep its detail", file: RU, from: "...(input.toViewportId ? { toViewportId: input.toViewportId } : {}), ", to: "" },
  { name: "a detail on the sheet it is made on is refused", file: RU, from: " && !input.toViewportId) throw", to: ") throw" },
  { name: "a callout does not carry its detail", file: CO, from: "...(ref.toViewportId ? { toViewportId: ref.toViewportId, detail:", to: "...(false ? { toViewportId: ref.toViewportId, detail:" },
  { name: "the schema refuses a detail", file: SCH, from: "    toViewportId: z.string().min(1).max(100).nullable().optional(),\n", to: "" },
  // the headline
  { name: "the headline says the sheets still show the model when something was not measured", file: CS, from: "unmeasured ? \"The latest issued drawing set matches the model for what could be measured; free dimensions were not recorded.\" : \"The latest issued drawing set still shows the model.\"", to: "\"The latest issued drawing set still shows the model.\"" },
  { name: "the revision-only note says the sheets still show the model when something was not measured", file: CS, from: "${unmeasured ? \" for what could be measured\" : \", so the sheets still show the model\"}", to: ", so the sheets still show the model" },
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
