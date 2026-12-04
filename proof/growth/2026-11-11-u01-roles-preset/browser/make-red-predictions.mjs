// U-01 tick-prep (2026-11-11): builds red-predictions.json from the modules the DEV SERVER actually sends.
// The rewrite text is taken from the served (transformed) module, not from the source file, and it must be found
// exactly once, so a red run can never be green because the text was not there. Run: node make-red-predictions.mjs <base url>
import { writeFileSync } from "node:fs";
import { join } from "node:path";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const get = async (path) => {
  const response = await fetch(new URL(path, baseUrl).href);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.text();
};

const studio = await get("/src/studio/Studio.tsx");
const settings = await get("/src/studio/SettingsRail.tsx");

const presetBranch = [
  "\t\t\t\t} else {",
  "\t\t\t\t\tconst preset = loadRolePreset();",
  "\t\t\t\t\tif (preset !== \"everyone\") s.setPane(landingPane(preset));",
  "\t\t\t\t}",
].join("\n");
const presetBranchRed = "\t\t\t\t} else { /* RED MUTANT: the role preset branch removed */ }";
const clearCall = "clearLastPanes(localStorage);";
const clearRed = "/* RED MUTANT: the remembered screens are not cleared */";
const copyRed = "clearLastPanes(localStorage); try { localStorage.setItem(\"xray:fencing-job:v2:copy\", localStorage.getItem(\"xray:fencing-job:v2\") || \"\"); } catch (error) { /* RED MUTANT: a second project record */ }";

const count = (text, needle) => text.split(needle).length - 1;
const breaks = {
  "no-preset-branch": {
    module: "/src/studio/Studio.tsx",
    from: presetBranch,
    to: presetBranchRed,
    claim: "the role preset decides the opening screen when the project has no remembered screen",
    expectedRed: ["role presets :: after a reload the architect preset opens on Design > Sketch & redesign"],
  },
  "no-clear-last-panes": {
    module: "/src/studio/SettingsRail.tsx",
    from: clearCall,
    to: clearRed,
    claim: "choosing a preset clears the remembered screen, so the preset decides the next open",
    expectedRed: ["role presets :: after a reload the estimator preset opens on Estimate > Costs & pricing"],
  },
  "second-project-record": {
    module: "/src/studio/SettingsRail.tsx",
    from: clearCall,
    to: copyRed,
    claim: "choosing a preset copies nothing: no second project record appears",
    expectedRed: ["no separate data copies :: choosing a preset changes nothing else in the browser storage"],
  },
};

for (const [name, spec] of Object.entries(breaks)) {
  const text = spec.module === "/src/studio/Studio.tsx" ? studio : settings;
  const found = count(text, spec.from);
  if (found !== 1) throw new Error(`${name}: the text to rewrite was found ${found} times in ${spec.module}`);
  console.log(`${name}: the rewrite text is found exactly once in ${spec.module}`);
}

writeFileSync(join(import.meta.dirname, "red-predictions.json"), JSON.stringify({ baseUrl, madeFrom: "the modules the dev server sends", breaks }, null, 2) + "\n");
console.log("red-predictions.json written");
