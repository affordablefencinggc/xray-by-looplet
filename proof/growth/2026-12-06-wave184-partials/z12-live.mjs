import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { join, resolve } from "node:path";

const dir = import.meta.dirname;
const repoRoot = resolve(dir, "../../..");
const outDir = join(dir, "z12");
mkdirSync(outDir, { recursive: true });
const resultPath = join(outDir, "z12-live.json");
const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", maxBuffer: 1 << 26 }).trim();

const evidence = {
  schema: "xray.z12.proof-expiry/v1",
  row: "Z-12",
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  commit: git(["rev-parse", "HEAD"]),
  checks: [],
  result: "RUNNING",
};

try {
  const { rows } = await import(new URL("../2026-10-22-az-pricing-rows/rows.mjs", import.meta.url));
  const run = spawnSync(process.execPath, ["scripts/proof-expiry.mjs", "--json"], { cwd: repoRoot, encoding: "utf8", maxBuffer: 1 << 26 });
  assert.ok(run.status === 0 || run.status === 1, "tool must exit 0 or 1, got " + run.status);
  const report = JSON.parse(run.stdout);
  evidence.toolExit = run.status;
  evidence.summary = report.summary;

  // 1. Every verified row in rows.mjs is covered
  const verifiedIds = Object.entries(rows).filter(([, r]) => r.state === "verified").map(([id]) => id).sort();
  const covered = report.results.filter((r) => ["current", "expired", "unpinned"].includes(r.status)).map((r) => r.id).sort();
  assert.deepEqual(covered, verifiedIds, "every verified row is reported");

  // 2. Independent git diff recomputation matches tool verdict for every pinned row
  for (const r of report.results.filter((x) => x.h0)) {
    const row = rows[r.id];
    const changed = git(["diff", "--name-only", r.h0, "HEAD", "--", ...row.code]).split(/\r?\n/).filter(Boolean);
    const expected = row.state === "verified" ? (changed.length ? "expired" : "current") : (changed.length ? "stale" : "fresh");
    assert.equal(r.status, expected, `${r.id}: tool=${r.status}, git=${expected}`);
    assert.deepEqual([...r.changed].sort(), [...changed].sort(), `${r.id}: same changed files`);
    evidence.checks.push({ id: r.id, state: row.state, status: r.status, pinnedCode: r.h0.slice(0, 8), changedFiles: r.changed.length });
  }

  // 3. Real history: old pin 021f3582 expires E-02 naming PriceBookPanel.tsx, while pinning to HEAD makes it current
  const { evaluateExpiry } = await import(new URL("../../../scripts/proof-expiry-lib.mjs", import.meta.url));
  const changedFiles = (h0, paths) => git(["diff", "--name-only", h0, "HEAD", "--", ...paths]).split(/\r?\n/).filter(Boolean);
  const OLD_PIN = "021f3582";
  const oldRes = evaluateExpiry({ "E-02": rows["E-02"] }, { [rows["E-02"].pkg]: { ids: ["E-02"], h0: OLD_PIN } }, changedFiles)[0];
  assert.equal(oldRes.status, "expired");
  assert.ok(oldRes.changed.includes("src/studio/pricing/PriceBookPanel.tsx"));
  const headPin = git(["rev-parse", "HEAD"]);
  const headRes = evaluateExpiry({ "E-02": rows["E-02"] }, { [rows["E-02"].pkg]: { ids: ["E-02"], h0: headPin } }, changedFiles)[0];
  assert.equal(headRes.status, "current");
  evidence.realHistory = { row: "E-02", oldPin: OLD_PIN, oldStatus: oldRes.status, changed: oldRes.changed, headPin: headPin.slice(0, 8), headStatus: headRes.status };

  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.log(`Z-12 PASS: ${evidence.checks.length} pinned rows independently matched git diff; E-02 expired on ${OLD_PIN} (${oldRes.changed.length} files), current on HEAD`);
} catch (err) {
  evidence.result = "FAIL";
  evidence.failure = String(err instanceof Error ? err.message : err);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.error(evidence.failure);
  process.exitCode = 1;
}
