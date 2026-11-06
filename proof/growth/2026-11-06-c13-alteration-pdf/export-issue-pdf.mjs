// Writes the alteration issue-set PDF of the C-13 fixture (alterationSheetMarks.fixture.ts) with whatever exporter is in the tree, so that its pages can be drawn and read.
//   node --experimental-strip-types --no-warnings export-issue-pdf.mjs <out.pdf> [--styles none] [--scale 1:20] [--exporter alterationIssueExport.baseline.ts]
// --exporter names a file in src/studio/architect to export with instead of alterationIssueExport.ts: the "before" pictures are made with the exporter as it was at bedfe840b,
//   git show bedfe840b:src/studio/architect/alterationIssueExport.ts > src/studio/architect/alterationIssueExport.baseline.ts   (an untracked copy, deleted after the run)
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join, resolve } from "node:path";

const args = process.argv.slice(2);
const out = args[0];
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
if (!out) throw new Error("usage: export-issue-pdf.mjs <out.pdf> [--styles none] [--scale 1:20] [--exporter <file>]");
const architect = pathToFileURL(join(resolve(import.meta.dirname, "..", "..", ".."), "src", "studio", "architect")).href + "/";
const { plottedAlterationProject, ALTERATION_PLOT } = await import(architect + "alterationSheetMarks.fixture.ts");
const { exportAlterationIssueSetPdf } = await import(architect + (option("--exporter") ?? "alterationIssueExport.ts"));
const project = plottedAlterationProject({ styles: option("--styles") === "none" ? null : undefined, scale: option("--scale") });
const bytes = await exportAlterationIssueSetPdf(project, ALTERATION_PLOT.issue);
writeFileSync(out, bytes);
console.log(`${out}: ${bytes.length} bytes`);
