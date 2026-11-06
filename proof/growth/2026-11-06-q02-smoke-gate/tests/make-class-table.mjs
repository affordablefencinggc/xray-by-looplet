// Markdown table of the Q-02 per-class expected-red runs from tests/class-red-<id>.json. node make-class-table.mjs
import { readFileSync } from "node:fs";
import { join } from "node:path";
const order = ["uncaught-page-error", "console-error", "http-500", "render-error", "horizontal-overflow"];
const cell = (t) => String(t).replace(/\s+/g, " ").replace(/\|/g, "/");
const lines = ["| Failure class (injection) | File | Predicted before the run | What the gate reported (1280x800, then 834x1112) | Exact | Restored byte for byte |", "|---|---|---|---|---|---|"];
for (const id of order) {
  const r = JSON.parse(readFileSync(join(import.meta.dirname, `class-red-${id}.json`), "utf8"));
  const pred = Object.entries(r.predicted.match).map(([screen, re]) => `${screen}: ${re}`).join("; ") + (r.predicted.screens ? "; no other screen" : "; other screens may follow");
  const got = Object.values(r.viewports).map((v) => `exit ${v.exitCode}, ${v.screensVisited} screens, problems on ${v.screensWithProblems.join(" and ")}`).join("; ");
  const samples = Object.entries(Object.values(r.viewports)[0].problems).map(([s, p]) => `${s}: ${p[0].replace(/\s+/g, " ").slice(0, 80)}`).join("; ");
  lines.push(["", cell(`${id}: ${r.why}`), "`" + r.file + "`", cell(pred), cell(`${got}. First problem per screen at 1280x800: ${samples}`), r.exact ? "yes" : "NO",
    `${r.restoredByteForByte ? "yes" : "NO"} (blob ${r.blobBefore.slice(0, 10)}, git status -- src empty: ${r.gitStatusSrc === ""})`, ""].join(" | ").trim());
}
console.log(lines.join("\n"));
