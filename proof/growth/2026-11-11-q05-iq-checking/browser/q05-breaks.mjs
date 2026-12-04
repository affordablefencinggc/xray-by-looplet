// Runs every deliberate break of q05-independent-requirements.mjs, one after the other: first against the repository's own unit tests for the row
// (does the existing suite notice it?), then in the browser at both sizes (--expect-red). Before each break the source tree must be clean and
// after each the three source files must hash exactly as they did before; the driver stops at the first difference.
//   node q05-breaks.mjs --base=http://127.0.0.1:8122/ [--only=name,name]
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";

const here = import.meta.dirname, root = resolve(here, "..", "..", "..", "..");
const arg = (name) => (process.argv.find((a) => a.startsWith("--" + name + "=")) ?? "").slice(name.length + 3);
const base = arg("base"), only = arg("only").split(",").filter(Boolean);
const names = ["missing-never", "blank-string-present", "null-present", "undefined-present", "first-finding-only", "void-layers-checked",
  "eval-ignores-rule-set", "choose-first", "selection-read-null", "selection-write-noop", "selection-stored-wrong", "panel-says-pass", "panel-hides-findings"];
const files = ["src/studio/architect/informationRequirements.ts", "src/studio/InformationRequirementsPanel.tsx", "src/studio/ModelCheckPanel.tsx", "src/studio/architect/model.ts"];
const hashes = () => Object.fromEntries(files.map((f) => [f, createHash("sha256").update(readFileSync(join(root, f))).digest("hex")]));
const git = (...a) => spawnSync("git", a, { cwd: root, encoding: "utf8" }).stdout.trim();
const harness = join(here, "q05-independent-requirements.mjs");
const originals = Object.fromEntries(files.map((f) => [f, readFileSync(join(root, f))]));
const results = [];
for (const name of names) {
  if (only.length && !only.includes(name)) continue;
  if (git("status", "--porcelain", "--", "src") !== "") throw Error("the source tree is not clean before " + name + ": " + git("status", "--porcelain", "--", "src"));
  const before = hashes();
  const unit = spawnSync(process.execPath, [harness, "--unit-only", "--break=" + name], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 });
  let unitInfo = null; try { unitInfo = JSON.parse(unit.stdout.trim().split("\n").at(-1)); } catch { unitInfo = { error: (unit.stdout + unit.stderr).slice(-300) }; }
  const browser = spawnSync(process.execPath, [harness, "--base=" + base, "--expect-red", "--break=" + name], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26, timeout: 1500000 });
  const out = (browser.stdout ?? "") + (browser.stderr ?? "");
  const after = hashes(), same = JSON.stringify(before) === JSON.stringify(after) && git("status", "--porcelain", "--", "src") === "";
  const row = { name, unit: unitInfo, browserValid: browser.status === 0, browserSaid: out.trim().split("\n").slice(0, 3).join(" // ").slice(0, 700), sourceRestored: same };
  results.push(row);
  console.log(JSON.stringify(row));
  if (!same) { for (const f of files) writeFileSync(join(root, f), originals[f]); throw Error("the source differs after " + name + "; it was put back from the bytes read at the start. Stopping."); }
}
writeFileSync(join(here, only.length ? "q05-breaks-partial.json" : "q05-breaks.json"), JSON.stringify({ tip: git("rev-parse", "HEAD"), results, summary: { breaks: results.length, browserRedAsExpected: results.filter((r) => r.browserValid).length, unitRed: results.filter((r) => r.unit?.unitRed).length, restored: results.every((r) => r.sourceRestored) } }, null, 2) + "\n");
console.log(JSON.stringify({ breaks: results.length, browserRedAsExpected: results.filter((r) => r.browserValid).length, unitRed: results.filter((r) => r.unit?.unitRed).length }));
