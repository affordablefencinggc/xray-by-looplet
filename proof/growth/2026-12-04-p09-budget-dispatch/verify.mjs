import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../../../", import.meta.url));
const h0 = "67c173bd7b91809f2a2a3ef70e0f001d93d2997f";
const wrapper = "src/lib/pricingResearchBudget.server.ts";
const suite = "src/lib/pricingResearchBudget.test.ts";
const original = "src/lib/pricingResearch.server.ts", originalSuite = "src/lib/pricingResearch.server.test.ts";
const extras = ["src/lib/secretBoundary.ts", "src/studio/pricing/pricingResearch.ts"];
const node = (args) => spawnSync(process.execPath, args, { cwd: repo, env: { SystemRoot: process.env.SystemRoot, PATH: process.env.PATH },
  encoding: "utf8", timeout: 30000 });
const pin = spawnSync("git", ["diff", "--exit-code", h0, "--", wrapper, suite, original, originalSuite, ...extras], { cwd: repo, encoding: "utf8" });
assert.equal(pin.status, 0, pin.stderr || pin.stdout);
const tap = ["--test", "--test-concurrency=1", "--test-reporter=tap"];
const red = node(["--import", "./proof/growth/2026-12-04-p09-budget-dispatch/bypass-dispatch.mjs", ...tap, "--test-name-pattern", "zero or one", suite]);
assert.equal(red.status, 1, red.stderr || red.stdout);
assert.match(red.stdout, /Expected a structured supplier search refusal/);
assert.match(red.stdout, /# fail 1\b/);
const green = node([...tap, suite, originalSuite]);
assert.equal(green.status, 0, green.stderr || green.stdout);
assert.match(green.stdout, /# tests 29\b/);
assert.match(green.stdout, /# pass 29\b/);
assert.match(green.stdout, /# fail 0\b/);
assert.match(green.stdout, /# skipped 0\b/);
console.log(JSON.stringify({ h0, node: process.version, deliberateBypass: { tests: 1, failed: 1, code: red.status, observed: "Expected a structured supplier search refusal" },
  guarded: { dispatchCases: 12, originalAdapterCases: 17, passed: 29, failed: 0, skipped: 0, code: green.status }, externalProviderCalls: 0 }, null, 2));
