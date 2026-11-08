// N-14 analysis (2026-11-08), probe 4: which words and hooks do the cited N-14 journeys still look for, and does the application still carry them? (The N-01 and N-07 analysis probe, with the three N-14 journeys and the
// analysis scenario in its list.)
// The chief's order for an analysis is "search each cited journey for renamed words". This probe does it mechanically: it takes every quoted string in each harness
// that looks like a screen word (starts with a capital letter, 4 to 70 characters, no slash) and every data- hook, and looks for the complete string in the source of the
// application (src/studio, the files that draw the electrical worksheet and its neighbours) as a quoted string or as JSX text. A word with no complete match is listed
// for a person to read; the list is a lead, not a verdict (a word can be built from pieces, and a word that is still there can sit on another control).
//
//   run from the repository root:  node proof/growth/2026-11-08-n14-analysis/probe/harness-words.mjs      writes harness-words.out.txt next to this file
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..", "..", "..");
const growth = join(here, "..", "..");

// The harness copies (byte-identical to the originals, except the revisions journey's derived copy), one entry per cited journey, then this analysis's own scenario (it must find its own words too).
const harnesses = [
  ["electrical-worksheet (10-22, cited by the 10-24 assessment)", "2026-11-08-n14-analysis-worksheet/browser/electrical-worksheet.mjs"],
  ["n14-test-result-import", "2026-11-08-n14-analysis-import/browser/n14-test-result-import.mjs"],
  ["electrical-summary-proof (Walk 39 C, raw CDP)", "2026-11-08-n14-analysis-summary-proof/h1/electrical-summary-proof.mjs"],
  ["n14-summary-revisions (derived copy)", "2026-11-08-n14-analysis-revisions/browser/n14-summary-revisions.mjs"],
  ["n14-handover-scenario (this analysis)", "2026-11-08-n14-analysis-scenario/h1/n14-handover-scenario.mjs"],
];

// Source text of the application, one string, files separated by a marker so a match can be traced back.
const sourceFiles = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) { if (name !== "node_modules") walk(full); }
    else if (/\.(ts|tsx|css)$/.test(name) && !/\.test\.tsx?$/.test(name)) sourceFiles.push(full);
  }
}
walk(join(root, "src"));
const sources = sourceFiles.map((file) => ({ file: relative(root, file).replace(/\\/g, "/"), text: readFileSync(file, "utf8") }));

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function whereWord(word) {
  // the complete string as a quoted string, a template piece, or JSX text
  const re = new RegExp("([\"'`>])" + escapeRe(word) + "([\"'`<])");
  return sources.filter((s) => re.test(s.text)).map((s) => s.file);
}
function whereHook(hook) {
  // a hook can be built from a prop (CsvImportBox writes data-<marker> and data-<marker>-status from marker="board-import"), so the bare name is also searched as a quoted string
  const bare = hook.replace(/^data-/, "");
  const candidates = [bare, bare.replace(/-status$/, "")].map((name) => new RegExp("([\"'`])" + escapeRe(name) + "([\"'`])"));
  return sources.filter((s) => s.text.includes(hook) || candidates.some((re) => re.test(s.text))).map((s) => s.file);
}

const lines = [];
const say = (t = "") => { lines.push(t); console.log(t); };
say("N-14 probe 4: do the words and hooks each cited N-14 journey looks for still exist in the application source?");
say("A word is searched as a complete quoted string or JSX text in src (not tests); a hook is searched as a substring. NOT FOUND is a lead to read, not a verdict.");
let totalMissing = 0;
for (const [name, rel] of harnesses) {
  const text = readFileSync(join(growth, rel), "utf8");
  const words = new Set();
  for (const m of text.matchAll(/(["'`])((?:\\.|(?!\1)[^\n])*)\1/g)) {
    const s = m[2];
    if (s.length >= 4 && s.length <= 70 && /^[A-Z]/.test(s) && !s.includes("/") && !s.includes("${") && /[a-z]/.test(s)) words.add(s.replace(/\\(.)/g, "$1"));
  }
  const hooks = new Set([...text.matchAll(/data-[a-z][a-z0-9-]*/g)].map((m) => m[0]));
  // words the journey hands to a locator (these are the screen words it needs; the wider list above also holds messages and test data)
  const locatorWords = new Set();
  for (const re of [/getByLabel\(\s*(["'`])([^\n]*?)\1/g, /getByText\(\s*(["'`])([^\n]*?)\1/g, /getByRole\(\s*["'][a-z]+["']\s*,\s*\{[^}]*?name:\s*(["'`])([^\n]*?)\1/g, /legend\(\s*(["'`])([^\n]*?)\1/g]) {
    for (const m of text.matchAll(re)) if (m[2] && !m[2].includes("${") && /[A-Za-z]/.test(m[2])) locatorWords.add(m[2]);
  }
  for (const m of text.matchAll(/text-is\(.?"([^"]+?).?"\)/g)) if (!m[1].includes("${")) locatorWords.add(m[1]);
  const missingLocator = [...locatorWords].filter((w) => whereWord(w).length === 0).sort();
  const missingWords = [...words].filter((w) => whereWord(w).length === 0).sort();
  const missingHooks = [...hooks].filter((h) => whereHook(h).length === 0).sort();
  totalMissing += missingLocator.length + missingHooks.length;
  say();
  say(`${name}  (${rel.split("/").pop()}): ${locatorWords.size} locator words (${missingLocator.length} not found), ${words.size} quoted words, ${hooks.size} hooks; not found: ${missingWords.length} quoted words, ${missingHooks.length} hooks`);
  for (const h of missingHooks) say(`   hook NOT FOUND   ${h}`);
  for (const w of missingLocator) say(`   LOCATOR word NOT FOUND   "${w}"`);
  for (const w of missingWords.filter((x) => !missingLocator.includes(x))) say(`   other quoted word NOT FOUND   "${w}"`);
}
say();
say(`Total locator-word and hook leads across the ${harnesses.length} harnesses: ${totalMissing}. (A locator word with no complete match can still be a word the page builds from pieces, and a word that is found can sit on another control; read each lead.)`);
writeFileSync(join(here, "harness-words.out.txt"), lines.join("\n").replace(/[^\x00-\x7e\n]/g, "?") + "\n", "ascii");
