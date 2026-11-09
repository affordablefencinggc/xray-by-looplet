// Searches the cited harnesses for words that may have MOVED: every UI string a harness looks for (button and field names, labels, texts, aria-labels, the sentences it asserts) is looked up in the product source (all non-test .ts and .tsx under src).
// A string not found is not necessarily a drift (a template or a pattern may build it) but is listed for reading. Plain regexes written here.
//   node moved-words.mjs <harness.mjs> ...      prints one block per harness; writes moved-words.json next to this file
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const files = [];
const walk = (dir) => { for (const e of readdirSync(dir, { withFileTypes: true })) { if (e.isDirectory()) { if (e.name !== "node_modules") walk(join(dir, e.name)); } else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) files.push(join(dir, e.name)); } };
walk(join(root, "src"));
const source = files.map((f) => readFileSync(f, "utf8")).join("\n");
const unescape = (s) => s.replace(/&amp;/g, "&");
const src = unescape(source);
const results = [];
for (const harness of process.argv.slice(2)) {
  const text = readFileSync(harness, "utf8");
  const strings = new Set(), patterns = new Set();
  const take = (re, group = 1) => { for (const m of text.matchAll(re)) strings.add(m[group]); };
  take(/getByRole\("[a-z]+",\s*\{\s*name:\s*"([^"]+)"/g);
  take(/getByLabel\("([^"]+)"/g);
  take(/getByText\("([^"]+)"/g);
  take(/getByPlaceholder\("([^"]+)"/g);
  take(/hasText:\s*"([^"]+)"/g);
  take(/\baria-label="([^"]+)"/g);
  take(/\[aria-label=\\?"([^"\\]+)\\?"\]/g);
  take(/has-text\('([^']+)'\)/g);
  take(/label:\s*"([^"]+)"/g);
  take(/\[(data-[a-z0-9-]+)(?:=[^\]]*)?\]/g); // data-attribute selectors
  for (const m of text.matchAll(/name:\s*\/((?:[^/\\\n]|\\.)+)\/([a-z]*)/g)) patterns.add(`${m[1]}/${m[2]}`);
  for (const m of text.matchAll(/(?:getByText|hasText:)\s*\(?\/((?:[^/\\\n]|\\.)+)\/([a-z]*)/g)) patterns.add(`${m[1]}/${m[2]}`);
  const missing = [], found = [];
  for (const s of strings) { if (s.length < 3) continue; (src.includes(s) || src.toLowerCase().includes(s.toLowerCase()) ? found : missing).push(s); }
  const missingPatterns = [], foundPatterns = [];
  for (const p of patterns) { const [body, flags] = [p.slice(0, p.lastIndexOf("/")), p.slice(p.lastIndexOf("/") + 1)]; let re; try { re = new RegExp(body, flags.includes("i") ? "i" : ""); } catch { continue; } (re.test(src) ? foundPatterns : missingPatterns).push(p); }
  results.push({ harness: basename(harness), strings: strings.size, found: found.length, missing, patterns: patterns.size, foundPatterns: foundPatterns.length, missingPatterns });
  console.log(`${basename(harness)}: ${strings.size} UI strings looked for, ${found.length} found in the source, ${missing.length} not found${missing.length ? ": " + missing.map((m) => JSON.stringify(m)).join(", ") : ""}; ${patterns.size} patterns, ${foundPatterns.length} match somewhere${missingPatterns.length ? "; NOT matching: " + missingPatterns.join(", ") : ""}`);
}
writeFileSync(join(import.meta.dirname, "moved-words.json"), JSON.stringify({ schema: "xray.moved-words/v1", sourceFiles: files.length, results }, null, 2) + "\n");
