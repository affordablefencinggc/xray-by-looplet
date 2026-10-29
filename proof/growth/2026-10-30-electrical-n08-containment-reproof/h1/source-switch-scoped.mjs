import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = process.cwd();
const current = "5be54206920077775001420885303a06a025c9ab";
const path = "src/studio/industries/quantity-surveying/QsMeasuredGeometryScope.tsx";
const marker = "<ElectricalContainmentPlanContext.Provider value={planRoutes}>";
const replacement = "<ElectricalContainmentPlanContext.Provider value={{ ...planRoutes, routes: [] }}>";
const mode = process.argv[2];
assert.ok(["red", "current"].includes(mode), "Usage: node source-switch-scoped.mjs red|current");
const git = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const blob = execFileSync("git", ["show", `${current}:${path}`], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const normalize = (text) => text.replace(/\r\n/g, "\n");
assert.equal(git(["rev-parse", "HEAD"]), current, "source mutation is pinned to current integration");
const original = blob.toString("utf8");
assert.equal((original.match(/ElectricalContainmentPlanContext\.Provider value=\{planRoutes\}/g) ?? []).length, 1, "provider seam must be unique");
const mutated = original.replace(marker, replacement);
assert.notEqual(mutated, original);
const file = resolve(root, path);
const actual = readFileSync(file, "utf8");
if (mode === "red") {
  assert.equal(normalize(actual), normalize(original), `${path} must match current integration before red mutation`);
  writeFileSync(file, mutated, "utf8");
} else {
  assert.equal(normalize(actual), normalize(mutated), `${path} must match the exact scoped red mutation before restoration`);
  writeFileSync(file, blob, "utf8");
}
const after = readFileSync(file);
const expectedAfter = mode === "red" ? Buffer.from(mutated, "utf8") : blob;
assert.equal(normalize(after.toString("utf8")), normalize(expectedAfter.toString("utf8")), "post-switch blob mismatch");
const receipt = {
  schema: "xray.n08-scoped-source-switch/v1",
  mode,
  headCommit: current,
  sourceBlobCommit: current,
  path,
  beforeSha256: digest(Buffer.from(actual, "utf8")),
  afterSha256: digest(after),
  mutation: mode === "red" ? "The measured-plan-route context is provided with an empty routes array; all other source files and HEAD remain at current integration." : "The exact current integration blob is restored.",
  startedAt: new Date().toISOString(),
};
const output = resolve(root, `proof/growth/2026-10-30-electrical-n08-containment-reproof/h1/source-switch-scoped-${mode}.json`);
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, JSON.stringify(receipt, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ mode, head: current, path, sha256: digest(after), output }, null, 2));
