import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const sourcePath = join(root, "src/studio/walkCollision.ts");
const runPath = join(root, "proof/growth/2026-10-28-r02-current-reproof/browser/r02-current-reproof.mjs");
const original = readFileSync(sourcePath);
const needle = "const RADIUS = .27,";
const source = original.toString("utf8");
assert.equal(source.split(needle).length - 1, 1, "current walk capsule radius is the expected baseline");
const mutant = source.replace(needle, "const RADIUS = .001,");
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

try {
  writeFileSync(sourcePath, mutant);
  for (const viewport of ["desktop-1280x800", "tablet-834x1112"]) {
    const result = spawnSync(process.execPath, [runPath, "http://127.0.0.1:8214/", "--expect-red", "--viewport=" + viewport, "--tag=" + viewport], { cwd: root, encoding: "utf8", timeout: 1200000 });
    const report = join(root, "proof/growth/2026-10-28-r02-current-reproof/browser/r02-current-red-" + viewport + ".json");
    const log = join(root, "proof/growth/2026-10-28-r02-current-reproof/browser/r02-current-red-" + viewport + ".log");
    writeFileSync(log, (result.stdout ?? "") + (result.stderr ?? ""));
    assert.equal(result.error, undefined, "browser runner started");
    assert.equal(result.status, 0, "red run must fail the browser assertion as expected");
    const evidence = JSON.parse(readFileSync(report, "utf8"));
    assert.equal(evidence.result, "FAIL");
    assert.match(evidence.failure, /the-feet-stop-short-of-the-wall-plane/);
    console.log(viewport + ": expected red at the wall collision radius check");
  }
} finally {
  writeFileSync(sourcePath, original);
}

const restored = readFileSync(sourcePath);
assert.equal(digest(restored), digest(original), "source was restored byte for byte");
console.log("walkCollision.ts restored byte for byte: " + digest(restored));
