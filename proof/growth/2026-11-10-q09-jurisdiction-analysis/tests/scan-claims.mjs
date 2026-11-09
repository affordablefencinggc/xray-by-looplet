// Q-09 analysis: every place the product's own source (non-test files under src/, engine/python/xray, public/) says something about compliance, conformance, certification or a named
// standard/code, classified by whether the same sentence negates it or lists it as an exclusion. Plain node, regexes written here. Prints a table and writes scan-claims.json.
//   node scan-claims.mjs [<repo root>]
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
const root = resolve(process.argv[2] ?? ".");
const SKIP = new Set(["node_modules", ".git", "dist", "proof", "screenshots", ".vercel", ".output"]);
const EXT = /\.(ts|tsx|mjs|py|json|md|html)$/;
const files = [];
function walk(dir) { for (const e of readdirSync(dir, { withFileTypes: true })) { if (SKIP.has(e.name)) continue; const p = join(dir, e.name); if (e.isDirectory()) walk(p); else if (EXT.test(e.name) && statSync(p).size < 2_000_000) files.push(p); } }
for (const d of ["src", "engine/python/xray", "public"]) { try { walk(join(root, d)); } catch { /* absent */ } }
const slash = (f) => f.split("\\").join("/");
const isTest = (f) => /\.test\.|\/tests?\/|\/test_|\.spec\./.test(slash(f));
// A claim word: the product says something IS compliant, conforming or certified.
const CLAIM = /\b(comply|complies|complying|compliant|compliance with|conforms?|conformance|conformity|certified|certifies|certification|meets? (?:the )?(?:requirements|code|standard)|satisfies (?:the )?(?:code|standard)|deemed[- ]to[- ]satisfy|in accordance with)\b/i;
// A named standard or code by its own designation.
const STANDARD = /\b(AS\/NZS ?\d{3,5}|AS ?\d{4,5}|NCC(?: ?20\d\d)?|BCA|National Construction Code|Building Code of Australia|ISO ?\d{3,5}|IEC ?\d{3,5}|NZS ?\d{3,5}|IBC|ASHRAE ?\d*|NFPA ?\d+|Eurocode|BS ?\d{4,5})\b/;
const NEGATION = /\b(not|no|never|cannot|can't|isn't|aren't|doesn't|do not|without|neither|nor|nothing|none|unverified|unchecked|exclud\w*|except|unless)\b|n't/i;
const sentences = (text) => text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length > 12);
const rows = [];
for (const file of files) {
  const rel = slash(relative(root, file));
  readFileSync(file, "utf8").split(/\r?\n/).forEach((line, i) => {
    if (!CLAIM.test(line) && !STANDARD.test(line)) return;
    for (const s of sentences(line)) {
      const c = CLAIM.exec(s), st = STANDARD.exec(s);
      if (!c && !st) continue;
      rows.push({ file: rel, line: i + 1, test: isTest(rel), kind: c && st ? "claim+standard" : c ? "claim-word" : "standard-named", match: c?.[0] ?? st?.[0], negated: NEGATION.test(s), text: s.replace(/\s+/g, " ").slice(0, 240) });
    }
  });
}
const prod = rows.filter((r) => !r.test);
const unnegatedClaims = prod.filter((r) => r.kind !== "standard-named" && !r.negated);
console.log(`files scanned ${files.length}; sentences with a claim word or a named standard: ${rows.length} (${prod.length} outside tests)`);
console.log(`claim-word sentences outside tests: ${prod.filter((r) => r.kind !== "standard-named").length}, of which NOT negated or excluded in the same sentence: ${unnegatedClaims.length}`);
const std = prod.filter((r) => r.kind !== "claim-word");
console.log(`sentences naming a standard or code outside tests: ${std.length} in ${new Set(std.map((r) => r.file)).size} files`);
for (const r of unnegatedClaims.slice(0, 80)) console.log(`  CLAIM? ${r.file}:${r.line} [${r.match}] ${r.text.slice(0, 170)}`);
writeFileSync(join(import.meta.dirname ?? ".", "scan-claims.json"), JSON.stringify({ schema: "xray.q09-claim-scan/v1", files: files.length, rows }, null, 2) + "\n");
