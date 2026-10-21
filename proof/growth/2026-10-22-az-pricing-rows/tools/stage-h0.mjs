// Usage: node stage-h0.mjs [--apply]
// Stages the single H0 code commit for this lane: every code, test and fixture file of the rows in rows.mjs, plus the
// manifest blob built from HEAD + ONLY this lane's suite lines (other lanes' lines in the working manifest are left
// unstaged). Without --apply it only prints the plan. It never stages proof folders (those belong to the H1 commits),
// never uses `git add -A`/`.`, and refuses when it finds a modified file it cannot classify.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const git = (args, input) => execFileSync("git", args, { cwd: root, encoding: "utf8", input, maxBuffer: 1 << 28 });
const apply = process.argv.includes("--apply");

// Other lanes' files that share this working tree. They stay unstaged.
const OTHERS = [/^src\/studio\/industries\/plumbing\//, /^src\/studio\/industries\/construction\//, /^planning\//, /^src\/studio\/architect\//, /^src\/studio\/industries\/electrical\//, /^\.gitignore$/, /^\.vibe\//];
// This lane's source areas. Anything else modified or new is reported and stops the run.
const MINE = [
  /^src\/studio\/pricing\//, /^src\/studio\/industries\/quantity-surveying\//, /^src\/studio\/persistence\/(migrationAudit|MigrationAuditPanel)/,
  /^src\/studio\/(persistence|projectRegistry|projectRecycleBin|ProjectLibrary)\.tsx?$/, /^src\/studio\/projectRecycleBin\.test\.ts$/, /^src\/studio\/assistant\/projectSwitch\.ts$/,
];
const MY_SUITES = [
  "src/studio/pricing/priceBookApply.test.ts", "src/studio/pricing/currencyConversion.test.ts", "src/studio/pricing/estimateAdjustments.test.ts", "src/studio/pricing/estimateEscalation.test.ts",
  "src/studio/pricing/estimateComposition.test.ts", "src/studio/pricing/quoteSeal.test.ts", "src/studio/pricing/priceBookSaveFeedback.test.ts", "src/studio/pricing/supplierComparison.test.ts",
  "src/studio/pricing/projectDuplicatePriceBooks.test.ts", "src/studio/projectRecycleBin.test.ts", "src/studio/persistence/migrationAudit.test.ts",
  "src/studio/industries/quantity-surveying/qsFrozenSnapshot.test.ts", "src/studio/industries/quantity-surveying/qsBuildUp.test.ts", "src/studio/industries/quantity-surveying/qsBuildUpExport.test.ts",
];

const status = git(["status", "--porcelain", "--untracked-files=all"]).split("\n").filter(Boolean).map(line => ({ code: line.slice(0, 2), path: line.slice(3) }))
  .filter(entry => !entry.path.startsWith("proof/growth/2026-10-22-"));
const mine = [], others = [], unknown = [];
for (const entry of status) {
  if (entry.path === "scripts/src-test-files.json") continue;
  if (OTHERS.some(re => re.test(entry.path))) others.push(entry.path);
  else if (MINE.some(re => re.test(entry.path))) mine.push(entry.path);
  else unknown.push(entry.path);
}
console.log(`H0 files (${mine.length}):\n  ` + mine.join("\n  "));
console.log(`\nLeft unstaged (other lanes, ${others.length}):\n  ` + (others.join("\n  ") || "(none)"));
if (unknown.length) { console.log("\nUNCLASSIFIED (stopping):\n  " + unknown.join("\n  ")); process.exit(2); }

// The manifest: HEAD plus this lane's lines only, in the working file's order.
const headLines = git(["show", "HEAD:scripts/src-test-files.json"]).split("\n");
const workingLines = readFileSync(resolve(root, "scripts/src-test-files.json"), "utf8").replace(/\r\n/g, "\n").split("\n");
const headSet = new Set(headLines);
const isMine = (line) => MY_SUITES.some(path => line.trim() === `"${path}",` || line.trim() === `"${path}"`);
const kept = workingLines.filter(line => headSet.has(line) || isMine(line));
const foreignAdded = workingLines.filter(line => !headSet.has(line) && !isMine(line));
const removedFromHead = headLines.filter(line => !workingLines.includes(line));
console.log(`\nManifest: ${workingLines.filter(isMine).length} of this lane's lines added; ${foreignAdded.length} other-lane line(s) left out${foreignAdded.length ? ":\n  " + foreignAdded.join("\n  ") : ""}`);
if (removedFromHead.length) { console.log("Working manifest REMOVED lines that are in HEAD (stopping):\n  " + removedFromHead.join("\n  ")); process.exit(2); }
for (const path of MY_SUITES) if (!kept.some(line => line.includes(`"${path}"`))) { console.log("Missing manifest line for " + path); process.exit(2); }
JSON.parse(kept.join("\n"));

if (!apply) { console.log("\n(dry run: nothing staged; pass --apply)"); process.exit(0); }
git(["add", "--", ...mine]);
const blob = git(["hash-object", "-w", "--stdin"], kept.join("\n")).trim();
git(["update-index", "--add", "--cacheinfo", `100644,${blob},scripts/src-test-files.json`]);
console.log("\nstaged:\n" + git(["diff", "--cached", "--stat"]));
