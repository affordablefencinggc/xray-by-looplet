// F-09: the two existing unit suites for delivery receiving, run green and then once under each deliberate break (breaks.mjs), so
// the unit layer and the browser layer can be compared. The source is restored byte for byte after each break and checked against HEAD.
//   node f09-unit-under-breaks.mjs
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { BREAKS, applyBreak, installRestoreOnExit, repoRoot, restoreAndVerify } from "./breaks.mjs";

const packageDir = dirname(import.meta.dirname);
const unitDir = join(packageDir, "unit");
mkdirSync(unitDir, { recursive: true });
const FILES = ["src/studio/industries/construction/deliveryReceiving.test.ts", "src/studio/industries/construction/constructionDeliveryForm.test.ts"];
const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
const glyph = (code) => new RegExp(String.fromCharCode(code), "g");
const ascii = (t) => t.replace(glyph(0x2714), "[pass]").replace(glyph(0x2716), "[fail]").replace(glyph(0x2139), "[info]").replace(glyph(0x25b6), ">").replace(glyph(0x2026), "...").replace(glyph(0x2013), "-").replace(glyph(0x2014), "-").replace(/[^\t\n\r -~]/g, "?");

function runSuites() {
  const result = spawnSync(process.execPath, ["--experimental-strip-types", "--test", ...FILES], { cwd: repoRoot, encoding: "utf8", windowsHide: true, timeout: 180_000 });
  const text = ascii(`${result.stdout ?? ""}${result.stderr ?? ""}`);
  const num = (name) => Number((new RegExp(`\\[info\\] ${name} (\\d+)`).exec(text) ?? [])[1] ?? NaN);
  const failedNames = [...text.matchAll(/^\[fail\] (.+?) \(\d/gm)].map((m) => m[1]);
  return { text, status: result.status, tests: num("tests"), pass: num("pass"), fail: num("fail"), failedNames: [...new Set(failedNames)] };
}

installRestoreOnExit();
const summary = { commit: git(["rev-parse", "HEAD"]), srcChangesAtStart: git(["status", "--porcelain", "--", "src"]), files: FILES, green: null, breaks: {} };
if (summary.srcChangesAtStart !== "") throw new Error("start from an untouched src tree: " + summary.srcChangesAtStart);

const green = runSuites();
writeFileSync(join(unitDir, "f09-unit-green.txt"), green.text);
summary.green = { status: green.status, tests: green.tests, pass: green.pass, fail: green.fail };

for (const name of Object.keys(BREAKS)) {
  try {
    applyBreak(name);
    const r = runSuites();
    writeFileSync(join(unitDir, `f09-unit-red-${name}.txt`), r.text);
    summary.breaks[name] = { file: BREAKS[name].file, layer: BREAKS[name].layer, status: r.status, tests: r.tests, pass: r.pass, fail: r.fail, failedNames: r.failedNames };
  } finally {
    summary.breaks[name] = { ...(summary.breaks[name] ?? {}), restore: restoreAndVerify() };
  }
}
const again = runSuites();
writeFileSync(join(unitDir, "f09-unit-green-after-restore.txt"), again.text);
summary.greenAfterRestore = { status: again.status, tests: again.tests, pass: again.pass, fail: again.fail };
summary.srcChangesAtEnd = git(["status", "--porcelain", "--", "src"]);
writeFileSync(join(unitDir, "f09-unit-summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify({ green: summary.green, greenAfterRestore: summary.greenAfterRestore, srcChangesAtEnd: summary.srcChangesAtEnd, breaks: Object.fromEntries(Object.entries(summary.breaks).map(([k, v]) => [k, { fail: v.fail, tests: v.tests, restored: v.restore?.every((x) => x.identical) }])) }, null, 1));
