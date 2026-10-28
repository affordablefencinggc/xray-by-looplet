import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = dirname(fileURLToPath(import.meta.url));
const codeCommit = "8fe4fd11d7a87e74a8cefe38e93114fd1f17ba86";
const evidenceOnlyTip = "fdeaa64374584ed437654ee2be5e1ca912987948";
const sourcePaths = ["src/studio/FirstPersonNavigation.ts", "src/studio/architect/Architect3D.tsx", "src/studio/architect/ArchitectWalkStart.tsx", "src/studio/architect/walkLevels.ts", "src/studio/architect/architect.css", "src/studio/walkStartPlacement.css", "src/studio/SourceBuildingViewer.tsx", "src/studio/walkCollision.ts", "src/studio/navigationMovement.ts"];
const repoRoot = join(pkg, "../../..");
assert.doesNotThrow(() => execFileSync("git", ["diff", "--quiet", codeCommit, evidenceOnlyTip, "--", ...sourcePaths], { cwd: repoRoot }), "R-02 source files differ between browser evidence commits");
const sha = (b) => createHash("sha256").update(b).digest("hex");
const json = (p) => JSON.parse(readFileSync(join(pkg, p), "utf8"));
const green = json("browser/r02-fly-walk.json");
const redCollision = json("browser/r02-fly-walk-red-collision-disabled-baseline.json");
const redBlocked = json("browser/r02-fly-walk-red-blocked-flag-disabled-baseline.json");
const redCollisionTablet = json("browser/r02-fly-walk-red-collision-disabled-baseline-tablet.json");
const redBlockedTablet = json("browser/r02-fly-walk-red-blocked-flag-disabled-baseline-tablet.json");
const walks = (run) => run.runs.flatMap((r) => r.walks ?? []);
const checks = (run) => walks(run).reduce((n, w) => n + (w.steps?.length ?? 0), 0);
const captures = [];
function validate(run, { mode, result, count, walkCount, checkCount, changes, manifest, viewports = null, failure = null }) {
  assert.ok([codeCommit, evidenceOnlyTip].includes(run.source.commit), `${mode} source commit pin`);
  assert.equal(run.mode, mode);
  assert.equal(run.result, result);
  assert.equal(run.source.changes, changes);
  assert.equal(run.screenshots.length, count, `${mode} capture count`);
  assert.equal(walks(run).length, walkCount, `${mode} journey count`);
  assert.equal(checks(run), checkCount, `${mode} check count`);
  if (viewports) assert.deepEqual(run.runs.map((r) => r.name), viewports, `${mode} viewport coverage`);
  if (failure) assert.match(run.failure, failure);
  if (mode === "green") assert.deepEqual(run.browserErrors, []);
  for (const shot of run.screenshots) {
    const bytes = readFileSync(join(pkg, shot.file));
    assert.equal(bytes.length, shot.bytes, `capture byte count ${shot.file}`);
    assert.equal(sha(bytes), shot.sha256, `capture hash ${shot.file}`);
    captures.push({ manifest, ...shot });
  }
}
validate(green, { mode: "green", result: "PASS", count: 38, walkCount: 4, checkCount: 106, changes: "", manifest: "browser/r02-fly-walk.json", viewports: ["desktop-1280x800", "tablet-834x1112"] });
validate(redCollision, { mode: "red", result: "FAIL", count: 3, walkCount: 1, checkCount: 15, changes: "M src/studio/walkCollision.ts", manifest: "browser/r02-fly-walk-red-collision-disabled-baseline.json", viewports: ["desktop-1280x800"], failure: /feet-are-on-the-ground-floor-level/ });
validate(redBlocked, { mode: "red", result: "FAIL", count: 5, walkCount: 1, checkCount: 19, changes: "M src/studio/walkCollision.ts", manifest: "browser/r02-fly-walk-red-blocked-flag-disabled-baseline.json", viewports: ["desktop-1280x800"], failure: /w-walks-forward-then-the-wall-blocks/ });
validate(redCollisionTablet, { mode: "red", result: "FAIL", count: 3, walkCount: 1, checkCount: 15, changes: "M src/studio/walkCollision.ts", manifest: "browser/r02-fly-walk-red-collision-disabled-baseline-tablet.json", viewports: ["tablet-834x1112"], failure: /feet-are-on-the-ground-floor-level/ });
validate(redBlockedTablet, { mode: "red", result: "FAIL", count: 5, walkCount: 1, checkCount: 19, changes: "M src/studio/walkCollision.ts", manifest: "browser/r02-fly-walk-red-blocked-flag-disabled-baseline-tablet.json", viewports: ["tablet-834x1112"], failure: /w-walks-forward-then-the-wall-blocks/ });

const inspection = json("inspection/inspection-index.json");
const seen = new Map();
for (const sheet of inspection.sheets) {
  const bytes = readFileSync(join(pkg, sheet.sheet));
  assert.ok(bytes.length > 0, `inspection sheet ${sheet.sheet}`);
  for (const shot of sheet.captures) {
    const key = `${shot.manifest}|${shot.file}|${shot.sha256}`;
    assert.ok(!seen.has(key), `capture appears in multiple sheets: ${key}`);
    seen.set(key, sheet.sheet);
  }
}
const expected = new Set(captures.map((s) => `${s.manifest}|${s.file}|${s.sha256}`));
assert.equal(seen.size, expected.size, "inspection coverage count");
for (const key of expected) assert.ok(seen.has(key), `capture lacks visual review sheet: ${key}`);

function files(dir, prefix = "") {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return files(path, rel);
    return rel === "evidence-index.json" ? [] : [rel];
  });
}
const now = new Date().toISOString();
const log = `# Verification log\n\n- Result: PASS\n- Verified at: ${now}\n- Code evidence anchor: ${codeCommit}; later proof-only tip: ${evidenceOnlyTip}.\n- R-02 source files are unchanged between those run commits.\n- Green: 4 journeys, 106 checks, 38 captures, 0 browser errors.\n- Expected red A: disabling collision failed at the Ground FFL check on desktop and tablet; 6 captures total.\n- Expected red B: disabling the blocked flag failed at the west-wall stop check on desktop and tablet; 10 captures total.\n- Visual review: all ${captures.length} captures appear exactly once in the inspection sheets.\n- Index rule: evidence-index.json covers every other package file and excludes itself to avoid recursive hashing.\n- Node: ${process.version}\n`;
writeFileSync(join(pkg, "verification.log.md"), log, "utf8");
const inventory = files(pkg).sort().map((path) => {
  const bytes = readFileSync(join(pkg, path));
  const role = path.startsWith("runs/") || path.startsWith("runs-red-") ? "browser-capture" : path.startsWith("inspection/") && path.endsWith(".png") ? "inspection-sheet" : path.startsWith("browser/") ? "browser-run-or-harness" : "documentation-or-index-source";
  return { path, bytes: bytes.length, sha256: sha(bytes), role };
});
writeFileSync(join(pkg, "evidence-index.json"), JSON.stringify({ schema: "xray.viewer-dependency-reproof/v1", row: "R-02", codeCommit, evidenceOnlyTip, verifiedAt: now, runs: { green: { journeys: 4, checks: 106, captures: 38 }, expectedRedCollisionDisabled: { desktop: { failure: redCollision.failure, captures: 3 }, tablet: { failure: redCollisionTablet.failure, captures: 3 } }, expectedRedBlockedFlagDisabled: { desktop: { failure: redBlocked.failure, captures: 5 }, tablet: { failure: redBlockedTablet.failure, captures: 5 } } }, visualReview: { screenshots: captures.length, sheets: inspection.sheets.length, mapping: "inspection/inspection-index.json" }, files: inventory }, null, 2) + "\n", "utf8");
console.log(`R-02 viewer reproof PASS: ${inventory.length} indexed package files; ${captures.length} captures visually mapped; source anchors ${codeCommit.slice(0, 8)} and ${evidenceOnlyTip.slice(0, 8)}`);