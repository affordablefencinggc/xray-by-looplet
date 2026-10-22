// Z-12 acceptance: "Dependency changes reopen affected completed acceptance rows." This harness runs the proof-expiry tool (scripts/proof-expiry.mjs) against
// the real repository and checks it three ways. It is a command, not a screen, so there are no browser runs or captures (the row is marked browserless).
//  1. The tool's verdict for every verified row matches a git diff recomputed here, independently of the tool's own code.
//  2. Every row the pricing-rows register calls verified is covered: none is silently skipped.
//  3. Real history: the pins the verified E-02 row had before it was re-proved (021f3582) make the tool call it expired, naming the files that changed and the
//     commits that changed them; the pin it has now makes it current.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "z12-proof-expiry.json");
const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", maxBuffer: 1 << 26 }).trim();
const SOURCE_PATHS = ["scripts/proof-expiry.mjs", "scripts/proof-expiry-lib.mjs", "scripts/proof-expiry.test.mjs"];
const evidence = {
  schema: "xray.z12.proof-expiry/v1", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) },
  fixtures: {}, runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};

try {
  const { rows } = await import(new URL("../../2026-10-22-az-pricing-rows/rows.mjs", import.meta.url));
  const run = spawnSync(process.execPath, ["scripts/proof-expiry.mjs", "--json"], { cwd: repoRoot, encoding: "utf8", maxBuffer: 1 << 26 });
  assert.ok(run.status === 0 || run.status === 1, "the tool exits 0 (all current) or 1 (something expired), not a crash: " + run.status + " " + run.stderr.slice(0, 200));
  const report = JSON.parse(run.stdout);
  evidence.toolExit = run.status;
  evidence.summary = report.summary;

  // 2. Every verified row is covered.
  const verifiedIds = Object.entries(rows).filter(([, r]) => r.state === "verified").map(([id]) => id).sort();
  const covered = report.results.filter((r) => ["current", "expired", "unpinned"].includes(r.status)).map((r) => r.id).sort();
  assert.deepEqual(covered, verifiedIds, "every verified row is reported");
  assert.ok(verifiedIds.length >= 10, "there are verified rows to check: " + verifiedIds.length);

  // 1. Independent recomputation for every pinned row, verified or partial.
  const checks = [];
  for (const r of report.results.filter((x) => x.h0)) {
    const row = rows[r.id];
    const changed = git(["diff", "--name-only", r.h0, "HEAD", "--", ...row.code]).split(/\r?\n/).filter(Boolean);
    const verified = row.state === "verified";
    const expected = verified ? (changed.length ? "expired" : "current") : (changed.length ? "stale" : "fresh");
    assert.equal(r.status, expected, r.id + ": the tool says " + r.status + " and a git diff says " + expected);
    assert.deepEqual([...r.changed].sort(), [...changed].sort(), r.id + ": the same changed files");
    checks.push({ id: r.id, state: row.state, status: r.status, pinnedCode: r.h0.slice(0, 8), changedFiles: r.changed.length });
  }
  evidence.checks = checks;

  // 3. Real history: E-02 against the code commit it was proved at before its re-proof.
  const { evaluateExpiry } = await import(new URL("../../../../scripts/proof-expiry-lib.mjs", import.meta.url));
  const changedFiles = (h0, paths) => git(["diff", "--name-only", h0, "HEAD", "--", ...paths]).split(/\r?\n/).filter(Boolean);
  const OLD_PIN = "021f3582";
  assert.equal(git(["cat-file", "-t", OLD_PIN]), "commit", "the old pin is a commit in this repository");
  const old = evaluateExpiry({ "E-02": rows["E-02"] }, { [rows["E-02"].pkg]: { ids: ["E-02"], h0: OLD_PIN } }, changedFiles)[0];
  assert.equal(old.status, "expired", "against its old pin E-02 is expired");
  assert.ok(old.changed.includes("src/studio/pricing/PriceBookPanel.tsx"), "naming the file that changed: " + old.changed.join(", "));
  const culprit = git(["log", "--format=%h %s", OLD_PIN + "..HEAD", "--", "src/studio/pricing/PriceBookPanel.tsx"]).split(/\r?\n/).filter(Boolean);
  assert.ok(culprit.length > 0, "and the commits that changed it");
  evidence.realHistory = { row: "E-02", oldPin: OLD_PIN, status: old.status, changed: old.changed, commits: culprit.slice(0, 5) };
  const now = report.results.find((r) => r.id === "E-02");
  assert.equal(now.status, "current", "against the pin it has now E-02 is current");
  evidence.realHistory.currentStatus = now.status;

  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("Z-12 PASS: " + JSON.stringify(report.summary) + "; E-02 expired against its old pin " + OLD_PIN + " (" + old.changed.join(", ") + "), current against its new one");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = String(error instanceof Error ? error.message : error).slice(0, 800);
  evidence.finishedAt = new Date().toISOString();
  mkdirSync(browserDir, { recursive: true });
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
}
void fileURLToPath;
