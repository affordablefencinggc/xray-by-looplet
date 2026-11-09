// U-02 analysis (2026-11-10): what does the command list return for what a person would type? About 90 queries (the names on the tabs, the words of the register rows and of the screens, what a tradesperson would say, and four typos) are put to the SAME function the
// list uses (searchCommands in src/studio/paletteCommands.ts, with a small synthetic project so that content matches can show), and the count and the top three results are written down. No browser: this is the matching alone (the list's rank: label prefix, then label, then keyword).
// Nothing is judged here; the README reads the table (queries with no result, results that are not what was meant).
//   run from the repository root:  node proof/growth/2026-11-10-u02-analysis/probe/palette-findability.mjs      writes palette-findability.out.txt next to this file
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { PALETTE_COMMANDS, searchCommands } from "../../../../src/studio/paletteCommands.ts";

const here = import.meta.dirname;
const content = {
  documents: [{ id: "doc-a", name: "Synthetic-Plan-A.pdf", source: "web" }],
  activeDocumentId: "doc-a",
  sheets: [{ pageIndex: 0, name: "Ground floor plan" }, { pageIndex: 1, name: "Site plan" }],
  runs: [{ id: "run-1", label: "Boundary fence north", sheet: 0, lengthM: 12.345 }],
  takeoffItems: [{ id: "item-1", name: "Colorbond panels", kind: "length" }],
};
const GROUPS = [
  ["the names on the tabs", ["drawings", "takeoff", "design", "visualise", "estimate", "checks", "settings", "measure", "sheets & files", "quantities & components", "sketch & redesign", "3d viewer", "renders", "costs & pricing", "review issues", "evidence & exports"]],
  ["what a person says for those screens", ["plans", "sheets", "pdf", "dxf", "import", "upload", "scale", "calibrate", "run", "area", "gate", "count", "marker", "items", "quantities", "components", "materials", "wall", "roof", "layout", "model", "viewer", "walk", "price", "price book", "rates", "supplier", "quote", "invoice", "cost", "pricing", "worksheet", "issues", "review", "evidence", "export", "csv", "proof", "report"]],
  ["trades and disciplines", ["electrical", "plumbing", "hvac", "fencing", "roofing", "structural", "concrete", "landscaping", "painting"]],
  ["actions and help", ["open a drawing", "open settings", "keyboard", "shortcuts", "help", "hotkeys", "undo", "redo", "save", "backup", "restore", "history", "layers", "blocks", "revision", "sheet set", "diagnostics", "report a problem", "login", "log in", "account", "mcp", "assistant", "theme", "skin", "dark mode", "language", "units", "metric", "imperial", "overview", "project overview", "home"]],
  ["project content (the synthetic project above)", ["ground floor", "site plan", "boundary", "fence", "colorbond", "synthetic", "run 01"]],
  ["typos and partial words", ["mesure", "pricng", "estmate", "calibrat", "meas", "est"]],
];
const lines = [];
const say = (t = "") => { lines.push(t); console.log(t); };
say(`U-02 findability: the command list holds ${PALETTE_COMMANDS.length} commands with nothing typed (nine of them are industry worksheets), and project content once something is typed.`);
say("Each line: the query, the number of results, the top three labels (a label is cut at 52 characters).");
let none = 0, total = 0;
const noResult = [];
for (const [title, queries] of GROUPS) {
  say(); say("== " + title);
  for (const q of queries) {
    const r = searchCommands(q, content);
    total++; if (!r.length) { none++; noResult.push(q); }
    say(`${q.padEnd(24)} ${String(r.length).padStart(2)}  ${r.slice(0, 3).map((c) => c.label.slice(0, 52)).join("  |  ") || "(nothing: the list says: Nothing matches ...)"}`);
  }
}
say();
say(`${total} queries, ${total - none} with a result, ${none} with none: ${noResult.join(", ")}`);
writeFileSync(join(here, "palette-findability.out.txt"), lines.join("\n") + "\n", "ascii");
