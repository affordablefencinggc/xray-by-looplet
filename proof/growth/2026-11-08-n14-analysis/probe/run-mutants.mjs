// N-14 analysis (2026-11-08): shows that the recount probe (invariants.ts) can go red. It runs the probe once unchanged (the control) and once for each deliberate one-line change to testHandover.ts
// that mutant-loader.mjs serves (no file is edited), and prints which of O1 (counts), O2 (finding counts) and O3 (complete exactly when no findings) failed and the first failure line.
// A mutant that leaves O1 to O3 green is reported as EQUIVALENT-OR-MISSED for a person to read; none is expected to be.
//
//   run from the repository root:  node proof/growth/2026-11-08-n14-analysis/probe/run-mutants.mjs      writes mutants.out.txt next to this file
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { MUTANTS } from "./mutant-loader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const lines = [];
const say = (t = "") => { lines.push(t); console.log(t); };
function run(name) {
  const result = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "--import", pathToFileURL(join(here, "mutant-register.mjs")).href, join(here, "invariants.ts")], {
    cwd: join(here, "..", "..", "..", ".."), encoding: "utf8", env: { ...process.env, ...(name ? { N14_MUTANT: name } : {}) }, timeout: 170000,
  });
  const out = (result.stdout ?? "") + (result.stderr ?? "");
  const verdicts = {};
  for (const key of ["O1", "O2", "O3"]) {
    const line = out.split("\n").find((l) => l.startsWith(key + " "));
    verdicts[key] = line ? (line.includes("held in all") ? "held" : "FAILED") : "no line (" + (result.status ?? "killed") + ")";
  }
  const first = out.split("\n").find((l) => l.includes("FAILED") && l.includes("first:")) ?? "";
  return { verdicts, first: first.replace(/^O\d\s+/, "").slice(0, 230), error: result.status !== 0 && !first ? out.trim().split("\n").slice(-3).join(" | ").slice(0, 300) : "" };
}

say("N-14 probe 2b: can the recount probe go red? One deliberate change at a time to testHandover.ts, served by a loader hook (no file edited), against the same 400 seeded worksheets");
const control = run(null);
say(`control (no change): O1 ${control.verdicts.O1}, O2 ${control.verdicts.O2}, O3 ${control.verdicts.O3}`);
let missed = 0;
for (const name of Object.keys(MUTANTS)) {
  const r = run(name);
  const red = Object.values(r.verdicts).some((v) => v === "FAILED");
  if (!red) missed += 1;
  say(`${name}: O1 ${r.verdicts.O1}, O2 ${r.verdicts.O2}, O3 ${r.verdicts.O3} -> ${red ? "RED" : "EQUIVALENT-OR-MISSED"}${r.error ? "  [" + r.error + "]" : ""}`);
  if (r.first) say(`    first failure: ${r.first}`);
}
say();
say(`${Object.keys(MUTANTS).length - missed} of ${Object.keys(MUTANTS).length} deliberate changes turned the probe red; the control stayed green.`);
writeFileSync(join(here, "mutants.out.txt"), lines.join("\n").replace(/[^\x00-\x7e\n]/g, "?") + "\n", "ascii");
