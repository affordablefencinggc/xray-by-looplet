import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const sourcePath = join(root, "src/studio/modelViewSnapshot.ts");
const runPath = join(root, "proof/growth/2026-10-28-r08-current-reproof/browser/r08-current-reproof.mjs");
const original = readFileSync(sourcePath);
const needle = "storage.setItem(modelViewRecordKey(snapshot.projectId, snapshot.documentId, snapshot.sourceSha256), text); return true;";
const source = original.toString("utf8");
assert.equal(source.split(needle).length - 1, 1, "current record-write path is the expected baseline");
const mutant = source.replace(needle, "return false;");
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

try {
  writeFileSync(sourcePath, mutant);
  for (const viewport of ["desktop-1280x800", "tablet-834x1112"]) {
    const result = spawnSync(process.execPath, [runPath, "http://127.0.0.1:8214/", "--expect-red", "--viewport=" + viewport, "--tag=" + viewport], { cwd: root, encoding: "utf8", timeout: 1200000 });
    const report = join(root, "proof/growth/2026-10-28-r08-current-reproof/browser/r08-current-red-" + viewport + ".json");
    const log = join(root, "proof/growth/2026-10-28-r08-current-reproof/browser/r08-current-red-" + viewport + ".log");
    writeFileSync(log, (result.stdout ?? "") + (result.stderr ?? ""));
    assert.equal(result.error, undefined, "browser runner started");
    assert.equal(result.status, 0, "red run must fail the browser assertion as expected");
    const evidence = JSON.parse(readFileSync(report, "utf8"));
    assert.equal(evidence.result, "FAIL");
    assert.match(evidence.failure, /(?:the-page-says-where-the-record-is-kept|after-a-reload-the-record-is-still-there-with-its-selection-and-note)/);
    console.log(viewport + ": expected red because snapshot storage was deliberately disabled at " + evidence.failure.split(":")[1].trim().split(":")[0]);
  }
} finally {
  writeFileSync(sourcePath, original);
}

const restored = readFileSync(sourcePath);
assert.equal(digest(restored), digest(original), "source was restored byte for byte");
console.log("modelViewSnapshot.ts restored byte for byte: " + digest(restored));
