import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = dirname(fileURLToPath(import.meta.url));
const codeCommit = "8fe4fd11d7a87e74a8cefe38e93114fd1f17ba86";
const sha = (b) => createHash("sha256").update(b).digest("hex");
const json = (p) => JSON.parse(readFileSync(join(pkg, p), "utf8"));
const green = json("browser/r01-orbit-pan-zoom-fit.json");
const red = json("browser/r01-orbit-pan-zoom-fit-red.json");
const walks = (run) => run.runs.flatMap((r) => r.walks ?? []);
const checks = (run) => walks(run).reduce((n, w) => n + (w.steps?.length ?? 0), 0);
const captures = [];
function validate(run, { mode, result, count, walkCount, checkCount, changes, failure = null }) {
  assert.equal(run.source.commit, codeCommit, `${mode} code commit pin`);
  assert.equal(run.mode, mode);
  assert.equal(run.result, result);
  assert.equal(run.source.changes, changes);
  assert.equal(run.screenshots.length, count, `${mode} capture count`);
  assert.equal(walks(run).length, walkCount, `${mode} journey count`);
  assert.equal(checks(run), checkCount, `${mode} check count`);
  if (failure) assert.match(run.failure, failure);
  if (mode === "green") assert.deepEqual(run.browserErrors, []);
  for (const shot of run.screenshots) {
    const bytes = readFileSync(join(pkg, shot.file));
    assert.equal(bytes.length, shot.bytes, `capture byte count ${shot.file}`);
    assert.equal(sha(bytes), shot.sha256, `capture hash ${shot.file}`);
    captures.push({ manifest: mode === "green" ? "browser/r01-orbit-pan-zoom-fit.json" : "browser/r01-orbit-pan-zoom-fit-red.json", ...shot });
  }
}
validate(green, { mode: "green", result: "PASS", count: 48, walkCount: 8, checkCount: 138, changes: "" });
validate(red, { mode: "red", result: "FAIL", count: 2, walkCount: 1, checkCount: 6, changes: "M src/studio/SourceModelViewer.tsx", failure: /fit-restores-the-opening-view/ });
const expiry = readFileSync(join(pkg, "proof-expiry-after-reproof.log"), "utf8");
assert.match(expiry, /R-01\s+expired/);
assert.match(expiry, /R-02\s+expired/);
assert.match(expiry, /R-14\s+stale/);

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
const log = `# Verification log\n\n- Result: PASS\n- Verified at: ${now}\n- Code commit: ${codeCommit}\n- Green: 8 journeys, 138 checks, 48 captures, 0 browser errors.\n- Expected red: injected no-op Fit failed at fit-restores-the-opening-view; 2 captures.\n- proof-expiry-after-reproof.log records unchanged chief register pins: R-01/R-02 expired against b13d9c82 and R-14 partial stale; no register was edited.\n- Visual review: all ${captures.length} captures appear exactly once in the inspection sheets.\n- Index rule: evidence-index.json covers every other package file and excludes itself to avoid recursive hashing.\n- Node: ${process.version}\n`;
writeFileSync(join(pkg, "verification.log.md"), log, "utf8");
const inventory = files(pkg).sort().map((path) => {
  const bytes = readFileSync(join(pkg, path));
  const role = path.startsWith("runs/") || path.startsWith("runs-red/") ? "browser-capture" : path.startsWith("inspection/") && path.endsWith(".png") ? "inspection-sheet" : path.startsWith("browser/") ? "browser-run-or-harness" : "documentation-or-index-source";
  return { path, bytes: bytes.length, sha256: sha(bytes), role };
});
writeFileSync(join(pkg, "evidence-index.json"), JSON.stringify({ schema: "xray.viewer-dependency-reproof/v1", row: "R-01", codeCommit, verifiedAt: now, runs: { green: { journeys: 8, checks: 138, captures: 48 }, expectedRed: { failure: red.failure, captures: 2 } }, visualReview: { screenshots: captures.length, sheets: inspection.sheets.length, mapping: "inspection/inspection-index.json" }, files: inventory }, null, 2) + "\n", "utf8");
console.log(`R-01 viewer reproof PASS: ${inventory.length} indexed package files; ${captures.length} captures visually mapped; code ${codeCommit}`);