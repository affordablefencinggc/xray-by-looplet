import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { evaluateExpiry, evaluateRegisterExpiry, parseVerifyPin, registerRows, summarise, summariseRegister } from "./proof-expiry-lib.mjs";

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

// Z-12, register-wide: a row ticked in the register but outside the pricing-rows package has no verify.mjs pin, but its own register text names the code commit it was proved at
// ("Code commit `sha`") and the files it depends on ("Code: `a`; `b`"). That is enough to say whether the code has moved since.
const REGISTER = [
  "# Professional workspace",
  "- [x] **H-06 Pipe sizing** - Acceptance text. State: verified. Code commit `aaaaaaa1`. Code: `src/a.ts`; `src/a.test.ts`. Proof: `proof/x/steps/H-06.md`. No production claim.",
  "- [ ] **H-07 Open row** - State: partial. Code commit `bbbbbbb2`. Code: `src/b.ts`.",
  "- [x] **H-08 Re-proved** - State: verified. Code commit `ccccccc3`. Code: `src/old.ts`. Re-proved later. Code commit `ddddddd4`. Code: `src/new.ts`; `src/new2.ts`. Proof: `proof/y`.",
  "- [x] **H-09 No pin** - State: verified. Proof: `proof/y`.",
  "- [x] **H-10 Pin only** - State: verified. Code commit `eeeeeee5`. Proof: `proof/z`.",
  "- [x] **H-11 Gone commit** - State: verified. Code commit `0badc0de`. Code: `src/g.ts`. Proof: `proof/g`.",
  "- [x] **H-12 Steady** - State: verified. Code commit `fffffff6`. Code: `src/steady.ts`. Proof: `proof/s`.",
];

test("the register's ticked rows are read with the last code commit and the files listed after it", () => {
  const rows = registerRows(REGISTER.join("\n"));
  assert.deepEqual(Object.keys(rows), ["H-06", "H-08", "H-09", "H-10", "H-11", "H-12"], "an unticked row is not read");
  assert.deepEqual([rows["H-06"].h0, rows["H-06"].code], ["aaaaaaa1", ["src/a.ts", "src/a.test.ts"]]);
  assert.deepEqual([rows["H-08"].h0, rows["H-08"].code], ["ddddddd4", ["src/new.ts", "src/new2.ts"]], "a re-proved row is judged against its LAST code commit and its list");
  assert.deepEqual([rows["H-09"].h0, rows["H-09"].code], [null, []], "a row that names no code commit has no pin");
  assert.deepEqual([rows["H-10"].h0, rows["H-10"].code], ["eeeeeee5", []], "a pin with no file list has no dependencies");
  assert.equal(rows["H-06"].title, "Pipe sizing");
});

test("a ticked row outside the pricing-rows package expires when a file it lists changed since its code commit; the rest are said, not guessed", () => {
  const rows = registerRows(REGISTER.join("\n"));
  const changed = (h0, paths) => paths.filter((p) => p === "src/new.ts" || p === "src/a.test.ts");
  const exists = (sha) => sha !== "0badc0de";
  const results = evaluateRegisterExpiry(rows, new Set(["H-06"]), changed, exists);
  assert.deepEqual(results.map((r) => [r.id, r.status]), [["H-08", "expired"], ["H-09", "no-pin"], ["H-10", "no-deps"], ["H-11", "bad-pin"], ["H-12", "current"]], "H-06 belongs to the pricing-rows package and is judged there, not here");
  assert.deepEqual(results[0].changed, ["src/new.ts"]);
  assert.deepEqual(summariseRegister(results), { ticked: 5, current: 1, expired: 1, noPin: 1, noDeps: 1, badPin: 1 });
});

test("a row that cites several code commits is judged against the newest of the last citation", () => {
  const md = [
    "- [x] **T-03 Backticked pair** - State: verified. Code commits `aaaaaaa1` and `bbbbbbb2`. Code: `src/t3.ts`. Proof: `p`.",
    "- [x] **T-11 Plain list** - State: verified. Code commits: ccccccc3, ddddddd4, eeeeeee5. Code: `src/t11.ts`; `src/t11.test.ts`. Proof: `p`.",
    "- [x] **T-12 Singular then plural** - State: verified. Code commit `fffffff6`. Code: `src/old.ts`. Later: Code commits `0000aaa7` and `0000bbb8`. Code: `src/new.ts`. Proof: `p`.",
  ].join("\n");
  const rows = registerRows(md);
  assert.deepEqual([rows["T-03"].h0s, rows["T-03"].h0, rows["T-03"].code], [["aaaaaaa1", "bbbbbbb2"], "bbbbbbb2", ["src/t3.ts"]], "by default the last one cited");
  assert.deepEqual([rows["T-11"].h0s, rows["T-11"].code], [["ccccccc3", "ddddddd4", "eeeeeee5"], ["src/t11.ts", "src/t11.test.ts"]]);
  assert.deepEqual([rows["T-12"].h0s, rows["T-12"].code], [["0000aaa7", "0000bbb8"], ["src/new.ts"]], "the last citation wins, plural or not");
  const newest = registerRows(md, (shas) => shas[0]);
  assert.equal(newest["T-11"].h0, "ccccccc3", "the caller decides which of several commits is the newest");
});

test("a row the pricing-rows package already judges is never judged twice", () => {
  const rows = registerRows(REGISTER.join("\n"));
  const all = new Set(Object.keys(rows));
  assert.deepEqual(evaluateRegisterExpiry(rows, all, () => [], () => true), []);
  assert.equal(evaluateRegisterExpiry(rows, new Set(), () => [], () => true).length, Object.keys(rows).length);
});

test("on the real register every ticked row is judged by the pricing-rows pins or by its own text, none twice and none dropped", async () => {
  const root = join(import.meta.dirname, "..");
  const text = readFileSync(join(root, "PROFESSIONAL-A-Z-CHECKLIST.md"), "utf8");
  const ticked = text.split("\n").filter((line) => /^- \[x\] \*\*[A-Z]{1,2}-\d{2} /.test(line)).length;
  const rows = registerRows(text);
  assert.equal(Object.keys(rows).length, ticked, "every ticked line is read");
  const { rows: pricing } = await import(new URL("../proof/growth/2026-10-22-az-pricing-rows/rows.mjs", import.meta.url));
  const covered = new Set(Object.keys(pricing));
  const results = evaluateRegisterExpiry(rows, covered, () => [], () => true);
  const outside = Object.keys(rows).filter((id) => !covered.has(id));
  assert.deepEqual(results.map((r) => r.id).sort(), outside.sort());
  assert.ok(results.every((r) => ["current", "expired", "no-pin", "no-deps", "bad-pin"].includes(r.status)));
});

test("the command with --register prints the register-wide verdict as JSON and leaves the standing exit code to the pricing-rows rule", () => {
  const root = join(import.meta.dirname, "..");
  let out, code = 0;
  try { out = execFileSync("node", [join(root, "scripts", "proof-expiry.mjs"), "--register", "--json"], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 }); } catch (error) { out = error.stdout; code = error.status; }
  const report = JSON.parse(out);
  assert.ok(report.register && report.register.summary && Array.isArray(report.register.results), "a register section is present");
  const s = report.register.summary;
  assert.equal(s.ticked, s.current + s.expired + s.noPin + s.noDeps + s.badPin);
  const standing = report.summary.expired || report.summary.unpinned ? 1 : 0;
  assert.equal(code, standing, "the register section does not change the exit code unless --strict-register is given");
});

test("--strict-register fails the command exactly when the register-wide report has a finding", () => {
  const root = join(import.meta.dirname, "..");
  const run = (...flags) => { try { return { out: execFileSync("node", [join(root, "scripts", "proof-expiry.mjs"), ...flags], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 }), code: 0 }; } catch (error) { return { out: error.stdout, code: error.status }; } };
  const s = JSON.parse(run("--register", "--json").out).register.summary;
  const findings = s.expired + s.noPin + s.noDeps + s.badPin;
  const standing = run("--json");
  const standingFails = (() => { const x = JSON.parse(standing.out).summary; return x.expired || x.unpinned ? 1 : 0; })();
  assert.equal(run("--strict-register", "--json").code, findings || standingFails ? 1 : 0);
});
