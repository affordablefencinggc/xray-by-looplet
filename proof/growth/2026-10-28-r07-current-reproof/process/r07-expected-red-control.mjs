import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const sourcePath = join(root, "src/studio/SourceBuildingViewer.tsx");
const runPath = join(root, "proof/growth/2026-10-28-r07-current-reproof/browser/r07-current-high-dpi.mjs");
const logPath = join(root, "proof/growth/2026-10-28-r07-current-reproof/process/r07-expected-red-control.log");
const original = readFileSync(sourcePath);
const needle = "visibility: options.visibility, section: options.section ?? createModelSection(model.bounds), selection: selected,";
const source = original.toString("utf8");
assert.equal(source.split(needle).length - 1, 1, "active section publication is the expected current code path");
const mutant = source.replace(needle, "visibility: options.visibility, selection: selected,");
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

try {
  writeFileSync(sourcePath, mutant);
  const tag = "section-omitted";
  const result = spawnSync(process.execPath, [runPath, "http://127.0.0.1:8214/", "--expect-red", "--tag=" + tag], { cwd: root, encoding: "utf8", timeout: 1200000 });
  const report = join(root, "proof/growth/2026-10-28-r07-current-reproof/browser/r07-current-red-" + tag + ".json");
  writeFileSync(logPath, (result.stdout ?? "") + (result.stderr ?? ""));
  assert.equal(result.error, undefined, "browser runner started");
  assert.equal(result.status, 0, "red run must detect the removed-section export");
  const evidence = JSON.parse(readFileSync(report, "utf8"));
  assert.equal(evidence.expectation, "expected-red");
  assert.equal(evidence.runs.length, 2, "one report covers both viewport runs");
  assert.equal(evidence.expectedRedReasons.length, 2);
  for (const viewport of ["desktop-1280x800", "tablet-834x1112"]) {
    assert.ok(evidence.expectedRedReasons.some((reason) => reason.startsWith(viewport) && reason.includes("detached-recorded-note-uses-renderer-pixel-scale")));
    console.log(viewport + ": expected red because section state was omitted from PNG publication");
  }
} finally {
  writeFileSync(sourcePath, original);
}

const restored = readFileSync(sourcePath);
assert.equal(digest(restored), digest(original), "source was restored byte for byte");
writeFileSync(logPath, readFileSync(logPath, "utf8") + "SourceBuildingViewer.tsx restored byte for byte: " + digest(restored) + "\n");
console.log("SourceBuildingViewer.tsx restored byte for byte: " + digest(restored));
