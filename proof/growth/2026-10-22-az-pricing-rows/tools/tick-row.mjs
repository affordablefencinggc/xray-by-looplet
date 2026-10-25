// Usage: node tick-row.mjs --row E-05 --h0 <sha> [--no-generate] [--host <name>]
// Lands one register row at the state its evidence supports: rewrites the row line, moves the state table, the
// reconciliation line and the checked-row list from the CURRENT counts, bumps validation.json and the crosswalk test
// expectations, appends the walkthrough entry, then regenerates the public pages and runs the planning suites.
// It reads whatever the files hold now, so it stays correct when other lanes tick rows in between.
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { hostname } from "node:os";
import { join, resolve } from "node:path";
import { rows } from "../rows.mjs";

const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const arg = (name, fallback = null) => { const i = process.argv.indexOf("--" + name); return i < 0 ? fallback : process.argv[i + 1]; };
const id = arg("row"), h0 = arg("h0"), host = arg("host", hostname().toUpperCase()), skipGenerate = process.argv.includes("--no-generate");
if (!id || !rows[id] || !h0) throw Error("Usage: tick-row.mjs --row <ID> --h0 <sha>");
const row = rows[id];
const P = (p) => join(root, p);
// The shared register files must be clean, or another lane's uncommitted edit would land in this row's commit.
if (!process.argv.includes("--force")) {
  const dirty = spawnSync("git", ["status", "--porcelain", "--", "PROFESSIONAL-A-Z-CHECKLIST.md", "planning/professional-coverage", "walkthrough.md", "public/industry-coverage"], { cwd: root, encoding: "utf8" }).stdout.trim();
  if (dirty) throw Error("Shared register files have uncommitted changes; commit or coordinate first:" + String.fromCharCode(10) + dirty);
}
const planningRun = () => {
  const files = [...readdirSync(P("planning/professional-coverage")).filter(f => f.endsWith(".test.mjs")).map(f => "planning/professional-coverage/" + f), "planning/industry-work/coordination.test.mjs"];
  const result = spawnSync("node", ["--test", ...files], { cwd: root, encoding: "utf8" });
  const output = result.stdout + result.stderr;
  const NLC = String.fromCharCode(10);
  return { status: result.status, failed: [...new Set([...output.matchAll(/^\s*✖ (.+?) \(\d/gm)].map(m => m[1]))], tail: output.split(NLC).slice(-30).join(NLC) };
};
const baseline = process.argv.includes("--no-generate") ? null : planningRun();
if (baseline && (baseline.failed.length || baseline.status !== 0)) throw Error("The planning suites already fail before this tick, so it will not edit anything: " + baseline.failed.join(" | ") + String.fromCharCode(10) + baseline.tail);
const NL = "\n";
const registerPath = "PROFESSIONAL-A-Z-CHECKLIST.md";
let text = readFileSync(P(registerPath), "utf8");
const eol = text.includes("\r\n") ? "\r\n" : "\n";
const lines = text.split(/\r?\n/);

// 1. The row line.
const rowRe = new RegExp("^- \\[([ x])\\] \\*\\*" + id + " [^*]+\\*\\*");
const at = lines.findIndex(line => rowRe.test(line));
if (at < 0) throw Error(id + ": register row not found");
const old = lines[at];
const oldState = (old.match(/State: ([a-z-]+)/) ?? [])[1];
const oldTick = old[3];
const evidenceStart = old.search(/State: [a-z-]+ \([^)]*\)\.?\s*/);
const afterState = evidenceStart < 0 ? "" : old.slice(evidenceStart).replace(/^State: [a-z-]+ \([^)]*\)\.?\s*/, "");
const oldEvidence = afterState.replace(/\s*Remaining:[\s\S]*?(?=\s*\[section|$)/, "").replace(/\s*\[section \d+\]\s*$/, "").trim();
const codeList = row.code.map(p => "`" + p + "`").join("; ");
const proofPath = `${row.pkg}/steps/${id}.md`;
const tick = row.state === "verified" ? "x" : " ";
const date = row.date ?? "2026-10-22";
const reviewed = `(reviewed by Claude ${date}, live dev browser on ${host}; Jev review pending)`;
const assessed = `(assessed ${date}; Jev review pending)`;
const earlier = oldEvidence ? ` Earlier assessment (${oldState}, 2026-09-10): ${oldEvidence}` : "";
const remaining = row.state === "verified" ? "" : ` Remaining: ${row.limits.slice(0, 2).join(" ")}`;
const title = (old.match(/\*\*[A-Z]{1,2}-\d{2} ([^*]+)\*\*/) ?? [])[1];
const acceptance = row.acceptance;
const newLine = `- [${tick}] **${id} ${title}** - ${acceptance} State: ${row.state} ${row.state === "verified" ? reviewed : assessed}. ${row.summary} Code commit \`${h0.slice(0, 8)}\`. Code: ${codeList}. Proof: \`${proofPath}\`.${remaining}${earlier} No production, native or customer-data claim. [section 03]`;
lines[at] = newLine;

// 2. The state table.
const stateRow = (state) => lines.findIndex(line => line.startsWith(`| ${state} | `));
const setCount = (state, delta) => { const i = stateRow(state); if (i < 0) throw Error("state table row missing: " + state); lines[i] = lines[i].replace(/^(\| [a-z-]+ \| )(\d+)( \|)/, (_, a, n, b) => a + (Number(n) + delta) + b); };
if (oldState !== row.state) { setCount(oldState, -1); setCount(row.state, +1); }
const count = (state) => Number((lines[stateRow(state)].match(/^\| [a-z-]+ \| (\d+) \|/) ?? [])[1]);
const states = Object.fromEntries(["verified", "partial", "planned", "gap", "in-progress", "dependency-blocked", "failed", "not-assessed"].map(s => [s, count(s)]));

// 3. The reconciliation line.
const reconAt = lines.findIndex(line => line.startsWith("Current reconciliation, "));
if (reconAt < 0) throw Error("reconciliation line missing");
lines[reconAt] = lines[reconAt]
  .replace(/\*\*\d+ \/ \d+ state coverage = \d+ verified \+ \d+ partial\*\*; planned \d+, gaps \d+, in-progress \d+, dependency-blocked \d+, failed \d+, not-assessed \d+\./,
    `**${states.verified + states.partial} / 375 state coverage = ${states.verified} verified + ${states.partial} partial**; planned ${states.planned}, gaps ${states.gap}, in-progress ${states["in-progress"]}, dependency-blocked ${states["dependency-blocked"]}, failed ${states.failed}, not-assessed ${states["not-assessed"]}.`);

// 4. The checked-row summary.
const checkedIds = lines.map(line => (line.match(/^- \[x\] \*\*([A-Z]{1,2}-\d{2}) /) ?? [])[1]).filter(Boolean).sort();
const summaryAt = lines.findIndex(line => /^\*\*\d+ A–Z rows carry a verified state, and \d+ rows are ticked:\*\* /.test(line));
if (summaryAt < 0) throw Error("checked summary missing");
const list = checkedIds.slice(0, -1).map(x => "`" + x + "`").join(", ") + ", and `" + checkedIds.at(-1) + "`";
lines[summaryAt] = lines[summaryAt].replace(/^\*\*\d+ A–Z rows carry a verified state, and \d+ rows are ticked:\*\* (?:`[A-Z]{1,2}-\d{2}`, )+and `[A-Z]{1,2}-\d{2}`/,
  `**${states.verified} A–Z rows carry a verified state, and ${checkedIds.length} rows are ticked:** ${list}`);
const total = Object.values(states).reduce((a, b) => a + b, 0);
if (total !== 375) throw Error(`state counts total ${total}, not 375: ${JSON.stringify(states)}`);
if (states.verified !== checkedIds.length) throw Error(`verified rows (${states.verified}) and ticked rows (${checkedIds.length}) disagree`);
writeFileSync(P(registerPath), lines.join(eol));

// 5. validation.json and the crosswalk test.
const validationPath = "planning/professional-coverage/validation.json";
let validation = readFileSync(P(validationPath), "utf8");
validation = validation.replace(/"verifiedRequirements": \d+/, `"verifiedRequirements": ${states.verified}`);
writeFileSync(P(validationPath), validation);
const testPath = "planning/professional-coverage/audit-crosswalk.test.mjs";
let test = readFileSync(P(testPath), "utf8");
const idsLiteral = "[" + checkedIds.map(x => JSON.stringify(x)).join(", ") + "]";
const swap = (re, to, label) => { if (!re.test(test)) throw Error("crosswalk pattern missing: " + label); test = test.replace(re, to); };
swap(/assert\.equal\(verified\.length, \d+\);/, `assert.equal(verified.length, ${states.verified});`, "verified.length");
swap(/(assert\.deepEqual\(checked\.map\(\(item\) => item\.id\)\.sort\(\), )\[[^\]]*\](\);)/, `$1${idsLiteral}$2`, "checked ids");
swap(/<strong>\d+<\/strong><span>Acceptance rows checked<\/span>/, `<strong>${states.verified}</strong><span>Acceptance rows checked</span>`, "checked tile");
swap(/<strong>\d+<\/strong><span>Rows assessed as verified<\/span>/, `<strong>${states.verified}</strong><span>Rows assessed as verified</span>`, "verified tile");
swap(/assert\.equal\(validation\.verifiedRequirements, \d+\);/, `assert.equal(validation.verifiedRequirements, ${states.verified});`, "validation count");
writeFileSync(P(testPath), test);

// 6. The walkthrough entry.
const walkPath = "walkthrough.md";
if (existsSync(P(walkPath))) {
  let walk = readFileSync(P(walkPath), "utf8");
  const entry = [
    "", `## ${date} - ${id} ${row.title}: ${oldState} to ${row.state}${row.state === "verified" ? `, ${states.verified - 1} to ${states.verified} verified` : ""}`, "",
    `- Acceptance: "${row.acceptance}" Landed as **${row.state}**${row.state === "verified" ? " and ticked" : " (not ticked)"}.`,
    `- Code commit \`${h0.slice(0, 8)}\`. ${row.summary}`,
    `- Proof: \`${row.pkg}/\` with the browser harness, passing JSON, inspected captures and logs, and \`${proofPath}\`.`,
    `- Limits: ${row.limits.join(" ")}`,
    `- Register after this commit: ${states.verified} verified / ${states.partial} partial at ${states.verified + states.partial} / 375 state coverage.`, "",
  ].join(NL);
  writeFileSync(P(walkPath), walk.replace(/\s*$/, "") + NL + entry);
}

console.log(`${id}: ${oldState} -> ${row.state}; verified ${states.verified}, partial ${states.partial}, ticked ${checkedIds.length}`);
if (!skipGenerate) {
  const generated = spawnSync("node", ["planning/professional-coverage/generate.mjs"], { cwd: root, encoding: "utf8" });
  console.log("generate: exit " + generated.status);
  if (generated.status !== 0) { console.log((generated.stdout + generated.stderr).split(String.fromCharCode(10)).slice(-25).join(String.fromCharCode(10))); process.exitCode = 1; }
  else {
    const after = planningRun();
    console.log(`planning suites: ${after.failed.length} failure(s)`);
    if (after.failed.length || after.status !== 0) { console.log("  FAILED: " + after.failed.join(" | ")); console.log(after.tail); process.exitCode = 1; }
  }
}
