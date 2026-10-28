import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const sourcePath = join(root, "src/studio/orbitKeyboard.ts");
const runPath = join(root, "proof/growth/2026-10-28-r14-current-reproof/browser/r14-current-reproof.mjs");
const original = readFileSync(sourcePath);
const needle = "if (!hadTabIndex || canvas.tabIndex < 0) canvas.tabIndex = 0;";
const source = original.toString("utf8");
assert.equal(source.split(needle).length - 1, 1, "current keyboard canvas tab-stop is the expected baseline");
const mutant = source.replace(needle, "if (!hadTabIndex || canvas.tabIndex < 0) canvas.tabIndex = -1;");
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

try {
  writeFileSync(sourcePath, mutant);
  for (const viewport of ["desktop-1280x800", "tablet-834x1112"]) {
    const result = spawnSync(process.execPath, [runPath, "http://127.0.0.1:8214/", "--expect-red", "--viewport=" + viewport], { cwd: root, encoding: "utf8", timeout: 1200000 });
    const report = join(root, "proof/growth/2026-10-28-r14-current-reproof/browser/r14-current-red-" + viewport + ".json");
    const log = join(root, "proof/growth/2026-10-28-r14-current-reproof/browser/r14-current-red-" + viewport + ".log");
    writeFileSync(log, (result.stdout ?? "") + (result.stderr ?? ""));
    assert.equal(result.error, undefined, "browser runner started");
    assert.equal(result.status, 0, "red run must fail the browser assertion as expected");
    const evidence = JSON.parse(readFileSync(report, "utf8"));
    assert.equal(evidence.result, "FAIL");
    assert.match(evidence.failure, /canvas-is-reached-by-tab/);
    console.log(viewport + ": expected red because the 3D canvas was removed from the Tab order");
  }
} finally {
  writeFileSync(sourcePath, original);
}

const restored = readFileSync(sourcePath);
assert.equal(digest(restored), digest(original), "source was restored byte for byte");
console.log("orbitKeyboard.ts restored byte for byte: " + digest(restored));
