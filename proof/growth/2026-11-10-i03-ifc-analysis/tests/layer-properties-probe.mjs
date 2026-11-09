// Reads and RUNS the shipped IFC exporter and its conversion report (src/studio/architect/ifc.ts and conversionReport.ts, edited by nobody) on a design whose wall layers carry the properties a layer can hold in X-Ray:
// density (kg/m3), waste allowance (%), rate revision, specification / supplier reference, rate per m2. Question: which of them reach the IFC file, and does the "what this export does not carry" report name each loss?
// Not a suite: it records what happens. Each property is changed ALONE on a copy of the demonstration, the file is exported twice (the time in its header is blanked) and the report is read.
//   node --experimental-strip-types tests/layer-properties-probe.mjs      prints one line per property and writes layer-properties-probe.json next to this file
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { demonstration, revise, validateProject } from "../../../../src/studio/architect/model.ts";
import { exportIfc } from "../../../../src/studio/architect/ifc.ts";
import { ifcReport } from "../../../../src/studio/architect/conversionReport.ts";

const normalise = (ifc) => ifc.replace(/(FILE_NAME\('[^']*',')[^']*(')/, "$1<time>$2");
const words = (r) => [...r.lost.flatMap((e) => [e.short, e.detail]), ...r.kept.flatMap((e) => [e.short, e.detail])].join(" | ").toLowerCase();
const base = demonstration("i03-layer-probe");
const baseline = normalise(exportIfc(base));
const change = (edit) => { const q = structuredClone(base); edit(q.walls[0].layers[0]); return validateProject(revise(base, q)); };
const cases = [
  { property: "densityKgM3 (alone)", edit: (l) => { l.densityKgM3 = 1800; }, mention: /densit|kg\/m/ },
  { property: "wastePercent (alone)", edit: (l) => { l.wastePercent = 7; }, mention: /waste/ },
  { property: "rateRevision (alone)", edit: (l) => { l.rateRevision = "R7"; }, mention: /rate revision|rates or supplier references/ },
  { property: "supplierReference (alone)", edit: (l) => { l.supplierReference = "SYN-REF-1"; }, mention: /rates or supplier references/ },
  { property: "rateM2 with its supplier reference and revision", edit: (l) => { l.rateM2 = 55; l.supplierReference = "SYN-REF-1"; l.rateRevision = "R7"; }, mention: /rates or supplier references/ },
  { property: "hatch (the drawing pattern)", edit: (l) => { l.hatch = l.hatch === "brick" ? "concrete" : "brick"; }, mention: /hatch/ },
];
const out = [];
for (const c of cases) {
  const p = change(c.edit), file = normalise(exportIfc(p)), report = ifcReport(p);
  const reachesFile = file !== baseline, named = c.mention.test(words(report)), lostLines = report.lost.map((e) => e.id);
  out.push({ property: c.property, reachesTheIfcFile: reachesFile, theReportNamesIt: named, reportLostIds: lostLines });
  console.log(`${c.property}: ${reachesFile ? "CHANGES the IFC file" : "does not reach the IFC file"}; the IFC report ${named ? "names it" : "does NOT name it"} (lost entries: ${lostLines.join(", ") || "none"})`);
}
writeFileSync(join(import.meta.dirname, "layer-properties-probe.json"), JSON.stringify({ schema: "xray.i03-layer-properties-probe/v1", results: out }, null, 2) + "\n");
