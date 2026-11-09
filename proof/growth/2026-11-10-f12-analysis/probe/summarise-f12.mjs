// F12 analysis: one table from the probe result files (read only). Usage: node summarise-f12.mjs > summary.out.txt
import { readFileSync } from "node:fs";
import { join } from "node:path";
const here = import.meta.dirname;
const load = (f) => JSON.parse(readFileSync(join(here, f), "utf8"));
const klass = (run) => {
  const t = run.toolbars[0]; if (!t) return "no toolbar";
  const b = t.buttons; const reach = b.filter((x) => x.gridOf25 === 25).length;
  const below = b.filter((x) => x.gridInViewport === 0).length;
  if (reach === b.length) return "clear (8 of 8 fully reachable at rest)";
  if (below === b.length) return "BELOW THE FOLD (0 of " + b.length + " in the viewport)";
  return "COVERED in the bottom row (" + reach + " of " + b.length + " reachable)";
};
const plan = (run) => (run.toolbars[0]?.positionedParent?.box?.[3] ?? "-");
const row = (r) => `${r.size.padEnd(9)} ${klass(r).padEnd(46)} plan ${String(plan(r)).padStart(4)} px; toolbar y ${r.toolbars[0] ? r.toolbars[0].box[1] : "-"}; strip ${r.strip ? r.strip.position : "-"} at y ${r.strip ? r.strip.box[1] : "-"}`;
const sets = [["tip, uncalibrated drawing (a drawing just opened)", "toolbar-reach-tip.json"], ["tip, calibrated drawing (scale locked)", "toolbar-reach-calibrated-sizes.json"], ["candidate A, uncalibrated", "toolbar-reach-candA-uncalibrated.json"], ["candidate A, calibrated", "toolbar-reach-candA-calibrated.json"], ["pre-pin (wave 136 rule cut out), uncalibrated", "toolbar-reach-pre-pin.json"]];
for (const [title, file] of sets) {
  const j = load(file); console.log("== " + title + " (" + file + (j.refused ? "; REFUSED: " + j.refused : "") + ")");
  for (const r of j.runs.filter((x) => x.screen === "Design")) console.log("  " + row(r));
}
const tab = load("toolbar-reach-tip-screens.json");
console.log("== other screens at rest on the tip, uncalibrated (toolbar-reach-tip-screens.json)");
for (const r of tab.runs) console.log("  " + r.size.padEnd(9) + " " + r.screen.padEnd(34) + klass(r));
const cal = load("toolbar-reach-calibrated.json");
console.log("== other screens at rest on the tip, calibrated (toolbar-reach-calibrated.json)");
for (const r of cal.runs) console.log("  " + r.size.padEnd(9) + " " + r.screen.padEnd(34) + klass(r));
