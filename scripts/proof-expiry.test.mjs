import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { evaluateExpiry, parseVerifyPin, summarise } from "./proof-expiry-lib.mjs";

test("a verify.mjs pin is read for its rows and code commit, and a file without one is not a pin", () => {
  const pin = parseVerifyPin('verifyRows({ ids: ["E-01", "E-02"], h0: "021f3582a1b2c3d4e5f60718293a4b5c6d7e8f90", h1: "09a57757ffffffffffffffffffffffffffffffff" });');
  assert.deepEqual(pin, { ids: ["E-01", "E-02"], h0: "021f3582a1b2c3d4e5f60718293a4b5c6d7e8f90" });
  assert.equal(parseVerifyPin("// nothing pinned here"), null);
  assert.equal(parseVerifyPin('verifyRows({ ids: [], h0: "021f3582" })'), null, "no rows, no pin");
});

test("only verified rows can expire; a changed dependency expires them, an unrelated change does not, a missing pin is reported", () => {
  const rows = {
    "A-01": { state: "verified", pkg: "p/a", code: ["src/a.ts", "src/a.test.ts"] },
    "A-02": { state: "verified", pkg: "p/a", code: ["src/b.ts"] },
    "A-03": { state: "partial", pkg: "p/a", code: ["src/a.ts"] },
    "A-04": { state: "partial", pkg: "p/c", code: ["src/a.ts"] },
    "A-05": { state: "partial", pkg: "p/d", code: ["src/z.ts"] },
    "B-01": { state: "verified", pkg: "p/none", code: ["src/c.ts"] },
  };
  const pins = { "p/a": { ids: ["A-01", "A-02"], h0: "abc1234" }, "p/c": { ids: ["A-04"], h0: "abc1234" }, "p/d": { ids: ["A-05"], h0: "abc1234" } };
  const changed = (h0, paths) => paths.filter(p => p === "src/a.ts");
  const results = evaluateExpiry(rows, pins, changed);
  assert.deepEqual(results.map(r => [r.id, r.status]), [["A-01", "expired"], ["A-02", "current"], ["A-04", "stale"], ["A-05", "fresh"], ["B-01", "unpinned"]], "a partial row with a pin is stale or fresh, never expired, and an unpinned partial row is not listed");
  assert.deepEqual(results[0].changed, ["src/a.ts"]);
  assert.deepEqual(summarise(results), { verified: 3, current: 1, expired: 1, unpinned: 1, partialFresh: 1, partialStale: 1 });
});

test("against a real git history: a later change to a dependency expires the row, and re-pinning at the new commit makes it current", () => {
  const dir = mkdtempSync(join(tmpdir(), "xray-expiry-"));
  const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();
  try {
    git("init", "-q");
    git("config", "user.email", "t@example.invalid"); git("config", "user.name", "t"); git("config", "commit.gpgsign", "false");
    mkdirSync(join(dir, "src"));
    writeFileSync(join(dir, "src/a.ts"), "one\n"); writeFileSync(join(dir, "src/other.ts"), "x\n");
    git("add", "."); git("commit", "-q", "-m", "code");
    const h0 = git("rev-parse", "HEAD");
    const changedSince = (base, paths) => git("diff", "--name-only", base, "HEAD", "--", ...paths).split("\n").filter(Boolean);
    const rows = { "A-01": { state: "verified", pkg: "p", code: ["src/a.ts"] } };
    assert.equal(evaluateExpiry(rows, { p: { ids: ["A-01"], h0 } }, changedSince)[0].status, "current");
    writeFileSync(join(dir, "src/other.ts"), "y\n"); git("commit", "-qam", "unrelated");
    assert.equal(evaluateExpiry(rows, { p: { ids: ["A-01"], h0 } }, changedSince)[0].status, "current", "a file the row does not depend on does not expire it");
    writeFileSync(join(dir, "src/a.ts"), "two\n"); git("commit", "-qam", "dependency changed");
    assert.equal(evaluateExpiry(rows, { p: { ids: ["A-01"], h0 } }, changedSince)[0].status, "expired");
    const h1 = git("rev-parse", "HEAD");
    assert.equal(evaluateExpiry(rows, { p: { ids: ["A-01"], h0: h1 } }, changedSince)[0].status, "current", "re-proving at the new commit makes it current");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
