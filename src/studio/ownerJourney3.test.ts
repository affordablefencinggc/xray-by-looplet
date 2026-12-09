import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AUTHORED_EXPORT_SCALE_EVIDENCE, authoredExportScale, isAuthoredDesignExportName } from "./authoredExport.ts";
import { DESIGN_MODE_KEY, initialDesignMode, readDesignMode, writeDesignMode } from "./designMode.ts";
import { GETTING_STARTED_STEPS } from "./gettingStartedSteps.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const fakeStorage = (initial: Record<string, string> = {}) => { const map = new Map(Object.entries(initial)); return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); } }; };

test("X-Ray's own exports of a design are recognised by name, and a plan someone else drew is not", () => {
  assert.equal(isAuthoredDesignExportName("Authored design revision 42.pdf"), true);
  assert.equal(isAuthoredDesignExportName("Reviewed alteration revision 7 basis Q-2026-001.pdf"), true);
  for (const name of ["Authored design revision.pdf", "My Authored design revision 42.pdf", "Authored design revision 42.pdf.exe", "Synthetic-Printed-Scale-Plan.pdf", "", null, undefined]) assert.equal(isAuthoredDesignExportName(name as never), false, String(name));
});

test("the sheet scale of an authored export is the design sheet's own ratio, within 1:1 and 1:1000", () => {
  assert.equal(authoredExportScale("50"), 50);
  assert.equal(authoredExportScale(100), 100);
  for (const bad of [0, -5, 5000, "x", null, undefined, Number.NaN]) assert.equal(authoredExportScale(bad), null, String(bad));
  assert.match(AUTHORED_EXPORT_SCALE_EVIDENCE(50), /1:50/);
});

test("Design opens where the person was; with no plan to annotate, or only X-Ray's own export, it opens on the architectural workspace", () => {
  assert.equal(initialDesignMode(null, false, false), "architect", "no plan at all: a designer starting from scratch");
  assert.equal(initialDesignMode(null, true, true), "architect", "only X-Ray's own export of the design");
  assert.equal(initialDesignMode(null, true, false), "source", "a plan to annotate");
  assert.equal(initialDesignMode("source", false, false), "source", "what the person chose wins");
  assert.equal(initialDesignMode("architect", true, false), "architect");
  const storage = fakeStorage();
  assert.equal(readDesignMode(storage, "job-a"), null);
  assert.equal(writeDesignMode(storage, "job-a", "architect"), true);
  assert.equal(readDesignMode(storage, "job-a"), "architect");
  assert.equal(readDesignMode(storage, "job-b"), null, "another project does not inherit it");
  storage.map.set(DESIGN_MODE_KEY + "job-a", "{damaged");
  assert.equal(readDesignMode(storage, "job-a"), null, "a damaged value is ignored");
  assert.equal(writeDesignMode(storage, "job-a", "other" as never), false);
  assert.equal(readDesignMode({ getItem: () => { throw Error("blocked"); } }, "job-a"), null);
});

test("the sync calibrates the authored sheet at its own scale, so the next day nothing asks for a scale", () => {
  const sync = read("./architect/SyncDesignMaterials.tsx");
  assert.match(sync, /authoredExportScale\(p\.sheet\.scale\)/);
  assert.match(sync, /now\.applyPrintedSheetScale\(ratio, AUTHORED_EXPORT_SCALE_EVIDENCE\(ratio\), now\.job\.revision, recoveryKey\)/);
  assert.ok(sync.indexOf("importPlan(imported)") < sync.indexOf("applyPrintedSheetScale"), "the scale is applied once the sheet is the open drawing");
  assert.match(sync, /catch \{ \/\* the quantities sync does not depend on the sheet scale \*\/ \}/, "a scale that cannot be set never fails the sync");
});

test("Design remembers its part per project, and the Visualise viewer shows an authored export as the design and never traces it", () => {
  const studio = read("./Studio.tsx");
  assert.match(studio, /initialDesignMode\(readDesignMode\(window\.localStorage, s\.job\.id\), Boolean\(plan\), isAuthoredDesignExportName\(plan\?\.name\)\)/);
  assert.match(studio, /writeDesignMode\(window\.localStorage, s\.job\.id, next \? "architect" : "source"\)/);
  const viewer = read("./SourceBuildingViewer.tsx");
  assert.match(viewer, /const authoredExport = isAuthoredDesignExportName\(binary\?\.name\);/);
  assert.match(viewer, /useStudio\.getState\(\)\.setDesignedBuilding\(buildDesignedScene\(saved\.value\)\)/);
  assert.match(viewer, /const canBuildFromActiveDrawing = !authoredExport && supportsLiveTraceSource\(/);
  assert.match(viewer, /const content = (!explicitCatalogRequested && )?kind === "live" && binary && !authoredExport/, "an authored export is never handed to the tracer");
  assert.match(viewer, /isAuthoredDesignExportName\(binary\?\.name\) \? "designed" : undefined/, "it opens on the designed model");
});

test("the first screen names drawing from scratch, and one project name is used everywhere with the design name as a sub-label", () => {
  assert.match(read("./Studio.tsx"), /data-testid="draw-it-yourself">No plan file\? <button .*>Draw it yourself in Design<\/button>/);
  assert.match(GETTING_STARTED_STEPS[0]!.detail, /No plan file\? Draw it yourself in Design\./);
  assert.match(read("./architect/ArchitectWorkspace.tsx"), /<h1>\{projectNameLabel\(projectName\)\.text\}<\/h1>\s+<p className="arch-design-name" data-testid="design-name">Design: \{p\.name\}<\/p>/);
  assert.match(read("./LiveWireframeViewer.tsx"), /<strong>\{projectNameLabel\(jobName\)\.text\}<\/strong>/);
  assert.match(read("./SourceBuildingViewer.tsx"), /<strong>Project: \{projectNameLabel\(job\.name\)\.text\}<\/strong>/);
});
