import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const read = name => readFileSync(new URL(name, import.meta.url));
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const report = JSON.parse(read("./captures/browser.json"));
const resources = JSON.parse(read("./captures/browser.resources.json"));
const filing = JSON.parse(read("./filing.json"));
assert.equal(report.combinedProduct, "6ae68c433d4eb65a391cab323fa947c93484a74d");
assert.equal(report.sourceCommit, resources.sourceCommit);
assert.equal(report.failure, undefined);
assert.equal(resources.exitCode, 0);
assert.equal(resources.aggregateCpuCapPercent, 20);
assert.equal(resources.capQueriedAndChildVerifiedBeforeResume, true);
assert.equal(resources.databaseUrlPresent, false);
assert.equal(resources.finalActiveJobProcesses, 0);
assert.ok(report.apiRequests.every(r => r.method === "GET" && r.http === 200));
assert.equal(report.apiRequests.length, 10);
assert.equal(report.configuredControlGets, 1);
assert.equal(report.configuredControlStoreOpens, 0);
assert.deepEqual(report.protectedWrites, []);
assert.deepEqual(report.errors, []);
assert.deepEqual([...new Set(report.blockedExternalHosts)], ["fonts.googleapis.com"]);
assert.equal(report.offlineFontStylesheets, 7);
assert.equal(report.browserStatusGets.length, 7);
assert.equal(report.views.length, 7);
const available = report.views.filter(view => view.providerStatus === "available");
assert.equal(available.length, 1);
assert.equal(available[0].submitDisabledWithQuery, false);
for (const view of report.views) {
  assert.equal(view.typedQuery, "Synthetic fixture bracket");
  if (view.providerStatus === "disabled") {
    assert.equal(view.submitDisabledWithQuery, true);
    assert.equal(view.message, "Firecrawl: " + report.statusResponse.message);
  }
}
assert.equal(filing.newlyFiled, 8);
assert.equal(report.captures.length, 8);
for (const cap of report.captures) {
  const bytes = read("./captures/" + cap.file);
  assert.equal(digest(bytes), cap.sha256);
  assert.equal(bytes.readUInt32BE(16), cap.width);
  assert.equal(bytes.readUInt32BE(20), cap.height);
  assert.equal(filing.verifiedCopies.find(f => f.source === cap.file)?.sha256, cap.sha256);
}
// Compare the recorded capture checkout to its claimed product tree, independent of later implementation branches.
execFileSync("git", ["diff", "--exit-code", report.combinedProduct, report.sourceCommit, "--", "src", "server", "migrations",
  "vite.config.ts", "scripts/fast-cdp.mjs", "proof/growth/2026-12-04-structural-studies/run-capped.py",
  "proof/growth/2026-12-04-p02-supplier-region/view.html", "proof/growth/2026-12-04-p02-supplier-region/view.tsx"], { cwd: root });
console.log("Verified 8 capture digests and dimensions, 7 populated-query observations, 10 normal status GETs, one configured control GET, zero protected writes and zero lingering task processes.");
