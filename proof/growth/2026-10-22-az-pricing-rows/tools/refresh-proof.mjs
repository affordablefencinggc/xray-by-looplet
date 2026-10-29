// Usage: node refresh-proof.mjs --h0 <sha> [--rows E-05,...] [--skip-gates] [--skip-harness] [--url http://127.0.0.1:8080/]
// Run AFTER the H0 code commit, on the committed tree. It re-takes every gate, suite log and browser run for each
// row's package, so the evidence in the proof commit was produced by exactly the commit it pins.
//   - refuses to run unless HEAD is the given H0 and the rows' code paths have no uncommitted change
//   - writes tests/typecheck-and-build.log (typecheck + vite build, the database migration is NOT run),
//     tests/src-tests.log (the standing suite summary) and each row's suite log
//   - runs each harness and requires result PASS, source.commit == H0 and empty source.changes
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
import { ROW_ORDER, rows } from "../rows.mjs";

const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const arg = (name, fallback = null) => { const i = process.argv.indexOf("--" + name); return i < 0 ? fallback : process.argv[i + 1]; };
const flag = (name) => process.argv.includes("--" + name);
const h0 = arg("h0"), only = arg("rows") ? arg("rows").split(",") : ROW_ORDER, url = arg("url", "http://127.0.0.1:8080/");
if (!h0) throw Error("Usage: refresh-proof.mjs --h0 <sha>");
const NL = String.fromCharCode(10);
const run = (command, args, options = {}) => spawnSync(command, args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, shell: process.platform === "win32" && command === "npx", ...options });
const git = (args) => run("git", args).stdout.trim();
const sha = (path) => createHash("sha256").update(readFileSync(join(root, path))).digest("hex");

const head = git(["rev-parse", "HEAD"]);
const H0full = git(["rev-parse", "--verify", h0 + "^{commit}"]);
if (run("git", ["merge-base", "--is-ancestor", H0full, head]).status !== 0) throw Error(`HEAD ${head} does not contain the H0 commit ${H0full}.`);
const SUITES = {
  "tests/unit-normalization-and-bom.log": ["src/studio/pricing/unitNormalization.test.ts", "src/studio/pricing/bomPricing.test.ts"],
  "tests/priceBookApply.log": ["src/studio/pricing/priceBookApply.test.ts"],
  "tests/currencyConversion.log": ["src/studio/pricing/currencyConversion.test.ts"],
  "tests/qs-new-suites.log": ["src/studio/industries/quantity-surveying/qsFrozenSnapshot.test.ts", "src/studio/industries/quantity-surveying/qsBuildUp.test.ts", "src/studio/industries/quantity-surveying/qsBuildUpExport.test.ts"],
  "tests/adjustments-suite.log": ["src/studio/pricing/estimateAdjustments.test.ts"],
  "tests/escalation-suite.log": ["src/studio/pricing/estimateEscalation.test.ts"],
  "tests/seal-and-composition.log": ["src/studio/pricing/estimateComposition.test.ts", "src/studio/pricing/quoteSeal.test.ts"],
  "tests/comparison-suite.log": ["src/studio/pricing/supplierComparison.test.ts"],
  "tests/suites.log": ["src/studio/pricing/projectDuplicatePriceBooks.test.ts", "src/studio/projectRegistry.test.ts", "src/studio/fencingStock.test.ts"],
  "tests/recycle-bin-suite.log": ["src/studio/projectRecycleBin.test.ts", "src/studio/projectRegistry.test.ts", "src/studio/assistant/projectSwitch.test.ts"],
  "tests/migration-audit-suite.log": ["src/studio/persistence/migrationAudit.test.ts", "src/studio/persistence.test.ts"],
  "tests/save-feedback-suite.log": ["src/studio/pricing/priceBookSaveFeedback.test.ts", "src/studio/pricing/priceBooks.test.ts", "src/studio/pricing/priceBookRevision.test.ts"],
  "tests/cost-control-suite.log": ["src/studio/pricing/costControl.test.ts", "src/studio/pricing/priceBooks.test.ts"],
  "tests/usage-cost-suite.log": ["src/studio/assistant/usageCost.test.ts", "src/studio/assistant/contextBudget.test.ts", "src/studio/assistant/capBound.test.ts"],
  "tests/conversation-suite.log": ["src/studio/assistant/conversation.test.ts", "src/studio/assistant/panelGeometry.test.ts", "src/studio/assistant/replayGuard.test.ts"],
  "tests/ai-material-suite.log": ["src/studio/construction/aiMaterials.test.ts", "src/lib/materialAi.server.test.ts"],
  "tests/layout-ai-suite.log": ["src/studio/architect/architect.test.ts", "src/studio/architect/architectAiCompare.test.ts", "src/studio/architect/layoutDiff.test.ts"],
  "tests/plain-words-suite.log": ["src/studio/assistant/permissions.test.ts", "src/studio/assistant/toolReceipt.test.ts", "src/studio/LiveAssistantVoice.scope.test.ts"],
  "tests/adversarial-stores-suite.log": ["src/studio/persistence/adversarialStores.test.ts", "src/studio/persistence/adversarialScaleShelf.test.ts", "src/studio/bomPersistence.test.ts", "src/studio/fencingRecipePersistence.test.ts"],
  "tests/takeoff-items-view-suite.log": ["src/studio/TakeoffItemsView.test.ts"],
  "tests/getting-started-suite.log": ["src/studio/gettingStarted.test.ts", "src/studio/onboardingDismiss.test.ts"],
  "tests/focus-contrast-suite.log": ["src/studio/focusContrast.test.ts"],
  "tests/architect-ai-compare-suite.log": ["src/studio/architect/architectAiCompare.test.ts"],
  "tests/palette-commands-suite.log": ["src/studio/paletteCommands.test.ts"],
  "tests/appearance-preferences-suite.log": ["src/studio/buildingAppearance.test.ts", "src/studio/buildingAppearance.scope.test.ts"],
  "tests/document-preview-suite.log": ["src/studio/documentPreview.test.ts"],
  "tests/rail-layout-suite.log": ["src/studio/railLayout.test.ts", "src/studio/assistantRailBounds.test.ts"],
  "tests/touch-targets-suite.log": ["src/studio/touchTargets.test.ts"],
  "tests/role-presets-suite.log": ["src/studio/rolePreset.test.ts"],
  "tests/z09-storage-suites.log": ["src/studio/persistence/adversarialStores.test.ts", "src/studio/architect/authoredSheetSet.test.ts"],
  "tests/proof-expiry-suite.log": ["scripts/proof-expiry.test.mjs"],
  "tests/credential-shapes-suite.log": ["src/lib/credentialShapes.test.ts"],
  "tests/storage-errors-suite.log": ["src/lib/storageErrors.test.ts", "src/studio/persistence.test.ts", "src/studio/persistence/migrationAudit.test.ts"],
  "tests/accessibility-rules-suite.log": ["src/studio/focusContrast.test.ts", "src/studio/touchTargets.test.ts"],
  "tests/storage-failure-suites.log": ["src/studio/pricing/priceBookSaveFeedback.test.ts", "src/lib/storageErrors.test.ts", "src/studio/persistence/adversarialStores.test.ts"],
  "tests/session-lease-suite.log": ["src/studio/persistence/workspaceLock.test.ts", "src/studio/persistence/workspaceSessionManager.scope.test.ts", "src/studio/persistence.test.ts"],
  "tests/export-log-suite.log": ["src/studio/exportLog.test.ts", "src/studio/persistence/adversarialStores.test.ts"],
  "tests/model-check-suite.log": ["src/studio/architect/modelCheck.test.ts"],
  "tests/pdf-style-parity-suite.log": ["src/studio/architect/pdfStyleParity.test.ts", "src/studio/architect/sheetExport.test.ts"],
  "tests/sheet-suggestions-suite.log": ["src/studio/sheetSuggestions.test.ts", "src/studio/sheetLifecycle.test.ts"],
  "tests/sheet-references-suite.log": ["src/studio/architect/sheetReferenceRules.test.ts", "src/studio/persistence/adversarialStores.test.ts"],
  "tests/free-dimensions-suite.log": ["src/studio/architect/freeDimensions.test.ts"],
  "tests/issue-sign-off-suite.log": ["src/studio/architect/issueSignOff.test.ts"],
  "tests/orbit-keyboard-suite.log": ["src/studio/orbitKeyboard.test.ts", "src/studio/architect/designImage.test.ts"],
  "tests/navigation-suite.log": ["src/studio/FirstPersonNavigation.test.ts", "src/studio/walkCollision.test.ts", "src/studio/WalkDoors.test.ts", "src/studio/walkStartHeading.test.ts", "src/studio/walkStartPlacement.test.ts", "src/studio/architect/walkLevels.test.ts"],
  "tests/viewpoint-record-suite.log": ["src/studio/modelViewSnapshot.test.ts", "src/studio/assistant/renderTool.test.ts", "src/studio/persistence/adversarialStores.test.ts", "src/studio/modelViewRecords.test.ts", "src/studio/renderViewTarget.test.ts", "src/studio/showDesignInViewer.test.ts", "src/studio/componentsRecord.test.ts", "src/studio/viewerSectionBounds.test.ts"],
  "tests/viewpoint-snapshot-suite.log": ["src/studio/modelViewSnapshot.test.ts", "src/studio/assistant/renderTool.test.ts"],
  "tests/roof-basis-suite.log": ["src/studio/architect/roofBasis.test.ts", "src/studio/architect/assemblyBreakdown.test.ts"],
  "tests/area-duplicates-suite.log": ["src/studio/takeoffAreaDuplicates.test.ts", "src/studio/takeoffMarkerDuplicates.test.ts"],
  "tests/smoke-screens-suite.log": ["scripts/smoke-screens-lib.test.mjs"],
  "tests/provenance-suite.log": ["src/studio/assistant/provenance.test.ts", "src/studio/assistant/workPacket.test.ts"],
  "tests/secret-boundary-suite.log": ["src/lib/secretBoundary.test.ts", "src/lib/minimaxAi.server.test.ts", "src/lib/assistantAi.server.test.ts", "src/lib/pricingResearch.server.test.ts", "src/lib/architectAi.server.test.ts", "src/lib/materialAi.server.test.ts"],
  "tests/permission-suite.log": ["src/studio/assistant/permissions.test.ts", "src/studio/assistantRailBounds.test.ts", "src/studio/assistant/rejectionJournal.test.ts"],
  "tests/workbook-import-suite.log": ["src/studio/pricing/priceWorkbook.test.ts", "src/studio/pricing/priceBooks.test.ts"],
  "tests/scenarios-suite.log": ["src/studio/pricing/scenarios.test.ts", "src/studio/pricing/priceBooks.test.ts", "src/studio/pricing/estimateComposition.test.ts"],
  "tests/preliminaries-suite.log": ["src/studio/pricing/preliminaries.test.ts", "src/studio/pricing/estimateComposition.test.ts", "src/studio/pricing/priceBooks.test.ts"],
};
const packages = [...new Map(only.map(id => [rows[id].pkg, rows[id]])).values()];
const codePaths = [...new Set(only.flatMap(id => rows[id].code))];
const movedSinceH0 = git(["diff", "--name-only", H0full, head, "--", ...codePaths]);
if (movedSinceH0) throw Error("This lane's code paths changed between H0 and HEAD:" + NL + movedSinceH0);
const dirty = git(["status", "--porcelain", "--", ...codePaths]);
if (dirty) throw Error("Uncommitted changes in the rows' code paths:" + NL + dirty);

let gates = null;
if (!flag("skip-gates")) {
  const started = (label, fn) => { const at = new Date().toISOString(); const result = fn(); return { label, started: at, finished: new Date().toISOString(), exit: result.status, output: (result.stdout ?? "") + (result.stderr ?? "") }; };
  const typecheck = started("npm run typecheck", () => run("npx", ["tsc", "--noEmit"]));
  if (process.env.DATABASE_URL) throw Error("DATABASE_URL is set; refusing to run anything that could migrate a database.");
  const binPath = join(root, "node_modules", ".bin") + (process.platform === "win32" ? ";" : ":") + process.env.PATH;
  const build = started("vite build (no db:migrate)", () => run("node", ["scripts/with-app-env.mjs", "vite", "build"], { env: { ...process.env, PATH: binPath } }));
  const suite = started("node scripts/run-src-tests.mjs", () => run("node", ["scripts/run-src-tests.mjs"]));
  gates = { typecheck, build, suite };
  console.log(`typecheck exit ${typecheck.exit}; build exit ${build.exit}; full suite exit ${suite.exit}`);
  if (typecheck.exit !== 0 || build.exit !== 0 || suite.exit !== 0) throw Error("A gate failed; no evidence was written.");
}

for (const row of packages) {
  const dir = join(root, row.pkg, "tests");
  mkdirSync(dir, { recursive: true });
  if (gates) {
    const header = [`${row.pkg.split("/").pop()} H0 typecheck and build`, `captured: ${new Date().toISOString()}`, `source.commit: ${head}`, `source.subject: ${git(["log", "-1", "--format=%s"])}`, "source.changes: (clean)"];
    const sections = [gates.typecheck, gates.build].flatMap(g => [`$ ${g.label}`, `started: ${g.started}`, `finished: ${g.finished}`, `exit: ${g.exit}`, "", g.output.split(NL).slice(-12).join(NL), ""]);
    writeFileSync(join(dir, "typecheck-and-build.log"), [...header, ...sections].join(NL));
    const summary = gates.suite.output.split(NL).filter(line => /^(Source test batch|ℹ (tests|pass|fail) )/.test(line));
    writeFileSync(join(dir, "src-tests.log"), [`# standing source suite at ${head}`, `exit: ${gates.suite.exit}`, ...summary, ""].join(NL));
  }
  for (const suite of rows[Object.keys(rows).find(id => rows[id].pkg === row.pkg)].suites) {
    const files = SUITES[suite.log];
    if (!files) throw Error("no test list for " + suite.log);
    const result = run("node", ["--experimental-strip-types", "--test", ...files]);
    writeFileSync(join(root, row.pkg, suite.log), result.stdout + result.stderr);
    console.log(`${row.pkg.split("/").pop()}: ${suite.log} exit ${result.status}`);
    if (result.status !== 0) throw Error("suite failed: " + suite.log);
  }
}

if (!flag("skip-harness")) {
  for (const row of packages) {
    const script = `${row.pkg}/browser/${row.harness}.mjs`;
    const result = run("node", [script, url], { timeout: 900_000 });
    const evidence = JSON.parse(readFileSync(join(root, `${row.pkg}/browser/${row.harness}.json`), "utf8"));
    const ok = result.status === 0 && evidence.result === "PASS" && evidence.browserErrors.length === 0 && evidence.source?.commit && run("git", ["merge-base", "--is-ancestor", H0full, evidence.source.commit]).status === 0 && !git(["diff", "--name-only", H0full, evidence.source.commit, "--", ...codePaths]) && !evidence.source?.changes;
    console.log(`${row.harness}: ${ok ? "PASS" : "FAIL"} (${evidence.screenshots.length} captures, source ${String(evidence.source?.commit).slice(0, 8)}, changes ${JSON.stringify(evidence.source?.changes)})`);
    if (!ok) throw Error("browser proof failed for " + row.harness + NL + (result.stdout + result.stderr).split(NL).slice(-12).join(NL));
  }
}
console.log("refresh complete at " + head);
