// Q-03 re-proof check (2026-10-28, w-reprove): the current example of "inspected PNG plus matching source diff" is the D-09
// re-proof. This script confirms, from git and the files themselves, that (1) the source diff that added the D-09 revision
// status exists in history and its lines are in the current file, (2) the D-09 re-proof captures exist, are tracked PNGs at
// both sizes, and (3) the re-proof README names the code file and records that every capture was opened and inspected.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const git = (...a) => execFileSync("git", a, { encoding: "utf8" }).trim();
const out = { checkedAt: new Date().toISOString(), head: git("rev-parse", "HEAD"), checks: [] };
const diffCommit = "56300c7d1";
const diff = git("show", "--format=%H %ad %s", "--date=short", diffCommit, "--", "src/studio/SourceDrawingRegister.tsx");
assert.match(diff, /revisionStatusLabel|Superseded/, "the D-09 commit's diff to SourceDrawingRegister.tsx adds the status label");
const current = readFileSync("src/studio/SourceDrawingRegister.tsx", "utf8");
assert.ok(current.includes('if (status === "superseded") return "Superseded";'), "the label code is in the current file");
out.checks.push({ id: "source-diff", commit: diff.split("\n")[0], diffLines: diff.split("\n").length, labelLineInCurrentFile: true });
const caps = ["desktop-1280x800", "tablet-834x1112"].flatMap(v => ["01-both-need-review", "02-p1-superseded-p2-current", "03-p1-retrieved-in-measure", "04-register-with-p1-active", "05-after-reload"].map(n => `proof/growth/2026-10-28-reprove-D-09/runs/${v}/${n}.png`));
for (const c of caps) { git("ls-files", "--error-unmatch", c); const b = readFileSync(c); assert.equal(b.toString("ascii", 1, 4), "PNG"); out.checks.push({ id: "capture", file: c, width: b.readUInt32BE(16), height: b.readUInt32BE(20), sha256: createHash("sha256").update(b).digest("hex") }); }
const readme = readFileSync("proof/growth/2026-10-28-reprove-D-09/README.md", "utf8");
assert.ok(readme.includes("src/studio/SourceDrawingRegister.tsx") && /all 10 opened and inspected/.test(readme), "the D-09 re-proof names the code and records inspection");
out.checks.push({ id: "readme-links-code-and-inspection", ok: true });
console.log(JSON.stringify(out, null, 2));
console.log("Q-03 example check passed.");
