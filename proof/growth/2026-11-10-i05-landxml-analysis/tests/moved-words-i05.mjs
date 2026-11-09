// Searches the cited LandXML harnesses for words that may have MOVED: every role name, quoted sentence (includes("..."), regex literals) and class selector they use is looked up in the product source (non-test .ts, .tsx and .css under src).
// A number inside a sentence may be built from a template, so a digit run also matches a ${...} placeholder. A string not found is listed for reading, it is not necessarily a drift.
//   node moved-words-i05.mjs <harness.mjs> ...      prints one block per harness; writes moved-words-i05.json next to this file
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const files = [];
const walk = (dir) => { for (const e of readdirSync(dir, { withFileTypes: true })) { if (e.isDirectory()) { if (e.name !== "node_modules") walk(join(dir, e.name)); } else if (/\.(ts|tsx|css)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) files.push(join(dir, e.name)); } };
walk(join(root, "src"));
const src = files.map((f) => readFileSync(f, "utf8")).join("\n");
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const found = (s) => src.includes(s) || new RegExp(escape(s).replace(/\d+/g, "(?:\\d+|\\$\\{[^}]*\\})")).test(src);
const results = [];
for (const harness of process.argv.slice(2)) {
  const text = readFileSync(harness, "utf8"), strings = new Set();
  const take = (re, group = 1, map = (x) => x) => { for (const m of text.matchAll(re)) strings.add(map(m[group])); };
  take(/\bname:\s*["']([^"']{3,})["']/g);
  take(/\.includes\(["']([^"']{3,})["']\)/g);
  take(/\.test\(/g, 0, () => "");
  for (const m of text.matchAll(/\/((?:[^/\\\n]|\\.){6,})\/\.test/g)) strings.add(m[1].replace(/\\(.)/g, "$1"));
  take(/hasText:\s*["']([^"']{3,})["']/g);
  for (const m of text.matchAll(/["'`]\.(arch-[a-z-]+)/g)) strings.add(m[1]);
  strings.delete("");
  const missing = [...strings].filter((s) => !found(s));
  results.push({ harness: basename(harness), looked: strings.size, found: strings.size - missing.length, missing });
  console.log(`${basename(harness)}: ${strings.size} strings looked for, ${strings.size - missing.length} found in the source, ${missing.length} not found${missing.length ? ": " + missing.map((m) => JSON.stringify(m)).join(", ") : ""}`);
}
writeFileSync(join(import.meta.dirname, "moved-words-i05.json"), JSON.stringify({ schema: "xray.moved-words/v2", sourceFiles: files.length, results }, null, 2) + "\n");
