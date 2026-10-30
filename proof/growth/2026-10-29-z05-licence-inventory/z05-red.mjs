// Z-05 red runs: a missing notice must fail the inventory check and the independent cross-check, and say which.
//
//   node z05-red.mjs [--package=class-variance-authority]
//
// Red 1, a package's notice is missing where it is installed: its LICENSE in node_modules is moved aside (renamed, never deleted).
// Red 2, the shipped notices file is missing a notice text: that package's block is cut from public/third-party-notices.txt.
// Each is put back in a finally block and checked byte for byte (SHA-256) before the next; the final state is checked green.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..", "..");
const name = (process.argv.find((a) => a.startsWith("--package=")) ?? "--package=class-variance-authority").slice(10);
const sha = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");
const run = (args) => { const r = spawnSync(process.execPath, args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 }); return { status: r.status, out: (r.stdout + r.stderr).trim().split(/\r?\n/).filter(Boolean) }; };
const check = () => run(["scripts/licence-inventory.mjs", "--check"]);
const cross = () => run([join(import.meta.dirname, "z05-crosscheck.mjs")]);
// What the inventory would say for this tree, without writing anything (the script's own buildInventory, read-only).
const problemsNow = async () => { const { buildInventory } = await import("../../../scripts/licence-inventory.mjs?" + Date.now()); return buildInventory(root).problems; };
const shipped = JSON.parse(readFileSync(join(root, "public/third-party-inventory.json"), "utf8"));
const pkg = shipped.packages.find((p) => p.name === name && p.installed);
if (!pkg || !pkg.notices.includes("LICENSE")) throw new Error(`${name} has no LICENSE notice in the inventory`);
const result = { package: { name: pkg.name, version: pkg.version, licence: pkg.licence, notices: pkg.notices }, runs: [] };

// ---- red 1
// Moved out of the package folder (a renamed file beside it would still be read as a licence file).
const licence = join(root, "node_modules", name, "LICENSE"), aside = join(mkdtempSync(join(tmpdir(), "z05-red-")), "LICENSE");
const before1 = sha(licence);
try {
  renameSync(licence, aside);
  const problems = await problemsNow();
  result.runs.push({ red: "notice missing in node_modules", moved: `node_modules/${name}/LICENSE`, check: check(), crossCheck: cross(),
    newProblems: problems.filter((p) => !shipped.problems.includes(p)) });
} finally { if (existsSync(aside)) renameSync(aside, licence); }
result.runs[0].restored = { sha256Before: before1, sha256After: sha(licence) };
if (before1 !== sha(licence)) throw new Error("LICENSE was not put back byte for byte");

// ---- red 2
const notices = join(root, "public/third-party-notices.txt");
const original = readFileSync(notices);
const text = original.toString("utf8");
const header = `\n---- ${pkg.name} ${pkg.version} (${pkg.licence})\n`;
const start = text.indexOf(header), end = text.indexOf("\n---- ", start + header.length);
if (start < 0 || end < 0) throw new Error("the package's notice block was not found");
try {
  writeFileSync(notices, text.slice(0, start) + text.slice(end));
  result.runs.push({ red: "notice text missing from the shipped notices file", cutCharacters: end - start, check: check(), crossCheck: cross() });
} finally { writeFileSync(notices, original); }
result.runs[1].restored = { sha256Before: createHash("sha256").update(original).digest("hex"), sha256After: sha(notices) };

// ---- green again
result.after = { check: check(), crossCheck: cross() };
result.result = result.runs.every((r) => r.check.status === 1 && r.crossCheck.status === 1) && result.after.check.status === 0 && result.after.crossCheck.status === 0 ? "RED AS EXPECTED, GREEN AFTER" : "UNEXPECTED";
writeFileSync(join(import.meta.dirname, "z05-red.json"), JSON.stringify(result, null, 2) + "\n");
for (const r of result.runs) console.log(`${r.red}: check exit ${r.check.status}, cross-check exit ${r.crossCheck.status}\n  ${[...r.check.out, ...r.crossCheck.out.filter((l) => l.includes("FAIL")), ...(r.newProblems ?? []).map((p) => "would list: " + p)].join("\n  ")}`);
console.log(`after: check exit ${result.after.check.status}, cross-check exit ${result.after.crossCheck.status}. ${result.result}`);
process.exit(result.result.startsWith("RED") ? 0 : 1);
