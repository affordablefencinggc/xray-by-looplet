import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { sectionRevisionFixture } from "./fixture.mjs";
import { addSectionRevision, applySectionRevision, inspectSectionRevision, previewSectionRevision, sectionRevisionKey, sectionRevisionLibrarySchema } from "../../../src/studio/industries/structural/sectionRevisionLibrary.ts";
import { createEmptyStructuralForm, calculateStructuralForm, structuralFormSchema } from "../../../src/studio/industries/structural/structuralForm.ts";
import { industryDraftKey, saveIndustryDraft } from "../../../src/studio/industries/draftStorage.ts";

const panel = new URL("../../../src/studio/industries/structural/StructuralSectionRevisionPanel.tsx", import.meta.url);
registerHooks({ load(url, context, next) {
  if (url !== panel.href) return next(url, context);
  return { format: "module", shortCircuit: true, source: ts.transpileModule(readFileSync(panel, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX },
  }).outputText };
} });
const { StructuralSectionRevisionPanel } = await import(panel.href);
const project = "synthetic-sections-alpha", wrongProject = "synthetic-sections-beta";
const populated = sectionRevisionFixture(project);
const render = (projectId, sections = populated.sections) => renderToStaticMarkup(createElement(StructuralSectionRevisionPanel, {
  value: populated.sectionRevisionLibrary, sections, projectId, disabled: true, onChange: () => assert.fail("Rendering wrote a draft"),
}));
assert.doesNotMatch(render(wrongProject), /Synthetic section catalogue|14\.882|10\.000|Table 4 row 2|data-section-revision-result/);
const markup = render(project);
for (const text of ["data-section-revision-result", "10.000 lb/ft", "14.882 kg/m", "Table 4 row 2", "revision A"]) assert.ok(markup.includes(text), text);
assert.match(render(project, [{ ...populated.sections[0], massKgPerM: undefined }]), /data-section-revision-stale/);
console.log("PASS read-only component exposed active values and source only in their project; a manual schedule edit withheld the applied result.");

// Both sessions use real app adapter functions and a single in-memory Web Storage namespace.
const stored = new Map();
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
  getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value),
} });
Object.defineProperty(globalThis, "navigator", { configurable: true, value: { locks: { request: (key, options, run) => {
  assert.equal(key, industryDraftKey(project)); assert.equal(options.mode, "exclusive"); return run();
} } } });
const savedForm = { ...createEmptyStructuralForm(), ...populated };
await saveIndustryDraft(project, "structural", 0, savedForm, null);
const { readIndustryDraftLibrary } = await import("../../../src/studio/industries/draftStorage.ts?reopened");
const restored = readIndustryDraftLibrary(project).drafts.structural.form;
assert.deepEqual(restored, savedForm);
assert.equal(readIndustryDraftLibrary(wrongProject), null);
const { sectionRevisionLibrary, ...schedule } = restored;
const selected = inspectSectionRevision(sectionRevisionLibrarySchema.parse(sectionRevisionLibrary), restored.sections, project);
assert.equal(selected.record.originalValue + " " + selected.record.unit, "10.000 lb/ft");
assert.equal(selected.scheduleKgPerM, "14.882");
assert.equal(calculateStructuralForm(schedule).memberSchedule.totalMassKg, 29.764);
console.log("PASS production project save and fresh adapter read preserved all original fields; the existing 2 m member schedule returned 29.764 kg.");
if (process.argv.includes("--integrated")) {
  const complete = structuralFormSchema.parse(restored);
  assert.deepEqual(complete, savedForm);
  assert.equal(calculateStructuralForm(complete).memberSchedule.totalMassKg, 29.764);
  console.log("PASS integrated Structural form schema and full schedule calculation accepted the complete project slot.");
}

const values = ["0.0005", "0.0015", "1.234499", "1.2345", "10.000", "0023.4000",
  ...Array.from({ length: 80 }, (_, index) => ((index + 1) * 59) + "." + String((index * 3817) % 100000).padStart(5, "0"))];
const cases = ["kg/m", "lb/ft"].flatMap(unit => values.map(originalValue => ({ originalValue, unit })));
const reference = spawnSync("python", ["-c", [
  "import sys,json", "from fractions import Fraction as F", "results=[]",
  "for case in json.load(sys.stdin):", " value=F(case['originalValue'])",
  " if case['unit']=='lb/ft': value=value*F('0.45359237')/F('0.3048')",
  " grams=value*1000; whole,remainder=divmod(grams.numerator,grams.denominator)",
  " whole+=int(2*remainder>=grams.denominator)",
  " results.append([str(whole//1000)+('.'+str(whole%1000).zfill(3)).rstrip('0').rstrip('.'),bool(remainder)])",
  "print(json.dumps(results))",
].join("\n")], { input: JSON.stringify(cases), encoding: "utf8" });
assert.equal(reference.status, 0, reference.stderr);
const expected = JSON.parse(reference.stdout);
for (const [i, input] of cases.entries()) {
  const result = previewSectionRevision({ ...selected.record, ...input });
  assert.equal(result.record.originalValue, input.originalValue);
  assert.equal(result.record.unit, input.unit);
  assert.deepEqual([result.scheduleKgPerM, result.rounded], expected[i]);
}
console.log("PASS " + cases.length + " independently rounded Python Fraction cases across kg/m and lb/ft; all original decimal spellings and units retained.");

let library = restored.sectionRevisionLibrary;
assert.throws(() => previewSectionRevision({ ...selected.record, source: "x".repeat(201) }));
for (let index = 1; index < 100; index++) library = addSectionRevision({ ...library, draft: { ...selected.record, revision: "SYN-" + index } }, project);
const last = library.entries.at(-1);
assert.equal(library.entries.length, 100);
assert.equal(addSectionRevision({ ...library, draft: last }, project).entries.length, 100);
assert.throws(() => addSectionRevision({ ...library, draft: { ...last, revision: "SYN-over" } }, project), /up to 100/);
const withSecond = applySectionRevision({ ...library, targetSectionId: "SEC-B", selectedKey: sectionRevisionKey(last) },
  [...restored.sections, { sectionId: "SEC-B", description: "Second synthetic section" }], project);
assert.equal(inspectSectionRevision(withSecond.library, withSecond.sections, project).record.revision, "SYN-99");
assert.equal(inspectSectionRevision({ ...withSecond.library, targetSectionId: "SEC-A" }, withSecond.sections, project).record.revision, "A");
console.log("PASS 100 revision boundary, idempotent re-entry at capacity, oversized source refusal and two independent applied section revisions.");
