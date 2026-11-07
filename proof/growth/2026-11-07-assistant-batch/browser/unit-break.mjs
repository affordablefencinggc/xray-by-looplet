// A deliberate break of one source line, a run of one unit suite, and the file put back byte for byte (git blob hash compared).
//   node unit-break.mjs <file> <anchor> <replacement> <suite> <log>
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
const [file, anchor, replacement, suite, log] = process.argv.slice(2);
const git = (a) => execFileSync("git", a, { encoding: "utf8" }).trim();
const original = readFileSync(file), text = original.toString("utf8"), before = git(["hash-object", file]);
if (text.split(anchor).length !== 2) { console.error("anchor must appear exactly once"); process.exit(2); }
let result;
try {
  writeFileSync(file, text.replace(anchor, () => replacement));
  result = spawnSync(process.execPath, ["--experimental-strip-types", "--test", suite], { encoding: "utf8" });
} finally { writeFileSync(file, original); }
const after = git(["hash-object", file]);
const lines = (result.stdout + result.stderr).split("\n").filter((l) => /^(✖|ℹ (tests|pass|fail)) /.test(l) || /^\s*✖ /.test(l));
const out = [`break: ${anchor}  ->  ${replacement}`, `suite: ${suite}`, `exit status with the break: ${result.status} (non-zero means the suite caught it)`, ...lines, `blob before ${before}`, `blob after  ${after}`, `restored byte for byte: ${before === after}`].join("\n");
writeFileSync(log, out + "\n"); console.log(out);
process.exit(before === after && result.status !== 0 ? 0 : 1);
