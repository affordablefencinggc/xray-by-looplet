import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// The chief registers new suites on integration. Exercise the stock manifest checker and
// all suites with this branch's additions, then put the exact original bytes back.
const manifest = "scripts/src-test-files.json";
const original = readFileSync(manifest);
const listed = JSON.parse(original);
const folder = "src/studio/industries/structural";
const additions = readdirSync(folder).filter(name => name.endsWith(".test.ts"))
  .map(name => join(folder, name).replaceAll("\\", "/")).filter(file => !listed.includes(file)).sort();
const expected = new Set(["modalStudy", "steelMemberCheck", "concreteMemberCheck", "structuralSolverScope",
  "materialMethodCheck", "connectionDemand", "foundationInteraction", "retainingStages",
  "sectionRevisionLibrary", "loadContributions", "barDrawingComparison"].map(name => folder + "/" + name + ".test.ts"));
assert.ok(additions.every(file => expected.has(file)), "Unexpected structural test manifest difference");
const procurementGate = process.argv[2];
if (["--p02", "--p04", "--p05", "--p09"].includes(procurementGate)) {
  const procurement = ["supplierCandidateScope", "supplierResearchFilters"];
  if (procurementGate !== "--p02") procurement.push("acceptedMatchPricing");
  if (["--p05", "--p09"].includes(procurementGate)) procurement.push("typedRateConditions");
  for (const name of procurement) {
    const file = "src/studio/procurement/" + name + ".test.ts";
    if (!listed.includes(file)) additions.push(file);
  }
}
if (procurementGate === "--p09") {
  for (const name of ["pricingResearchBudgetStore", "pricingResearchBudget", "pricingResearchHttp"]) {
    const file = "src/lib/" + name + ".test.ts";
    if (!listed.includes(file)) additions.push(file);
  }
}
console.log("Local manifest additions", JSON.stringify(additions));
const temporary = Buffer.from(JSON.stringify([...listed, ...additions], null, 2) + "\n");
try {
  writeFileSync(manifest, temporary);
  const run = spawnSync(process.execPath, ["scripts/run-src-tests.mjs"], { stdio: "inherit", windowsHide: true });
  if (run.error) throw run.error;
  process.exitCode = run.status ?? 1;
} finally {
  assert.ok(readFileSync(manifest).equals(temporary), "Manifest changed during this gate");
  writeFileSync(manifest, original);
  assert.ok(readFileSync(manifest).equals(original));
}
