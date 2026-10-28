// PDF text red runs: break one thing at a time, run the suite that carries the PDF text tests, record which tests go red, restore the file.
// Usage: node proof/growth/2026-10-29-pdf-text-printable/tests/red-mutations.mjs [out.json]
// Every mutation must match its target text exactly once and turn at least one "PDF text:" test (or the D-12 test that checks printable against the font) red. The files are restored afterwards.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const suites = ["src/studio/architect/sheetExport.test.ts", "src/studio/architect/issuedDrawingPdf.test.ts"];
const rule = "src/studio/architect/pdfText.ts", sheets = "src/studio/architect/sheets.ts", issued = "src/studio/architect/issuedDrawingPdf.ts";
const MINE = /^(PDF text:|D-12: printable)/;

const mutations = [
  // the rule itself
  { name: "text is not composed first (a base letter and a combining accent stay two characters)", file: rule,
    from: 'Array.from(text.normalize("NFC"), (character) => {', to: 'Array.from(text, (character) => {' },
  { name: "the last Latin-1 letter (y with a diaeresis) is no longer kept", file: rule,
    from: '(code >= 0xa0 && code <= 0xff)', to: '(code >= 0xa0 && code <= 0xfe)' },
  { name: "the euro sign is no longer kept", file: rule,
    from: '0x20ac, 0x2122]', to: '0x2122]' },
  { name: "the delete character (0x7f) is treated as drawable", file: rule,
    from: '(code >= 0x20 && code <= 0x7e)', to: '(code >= 0x20 && code <= 0x7f)' },
  { name: "a character the font has not got is kept, so the font refuses it", file: rule,
    from: '? character : "?";', to: '? character : character;' },
  { name: "a character the font has not got is dropped instead of printing a question mark", file: rule,
    from: '? character : "?";', to: '? character : "";' },
  // each place a string reaches the font
  { name: "the title block / caption text helper does not make its string printable", file: sheets,
    from: 'page.drawText(printable(value), { x: x * mm, y: (h - y) * mm, size, font, color: rgb(0.16, 0.19, 0.21) });', to: 'page.drawText(value, { x: x * mm, y: (h - y) * mm, size, font, color: rgb(0.16, 0.19, 0.21) });' },
  { name: "a text item of the drawing (a room label, a tag, a dimension) is measured and drawn as typed", file: sheets,
    from: 'value = printable(item.text ?? ""),', to: 'value = item.text ?? "",' },
  { name: "the title block fit measures the string as typed", file: sheets,
    from: 'fitTextMeasured(printable(value), size, available,', to: 'fitTextMeasured(value, size, available,' },
  { name: "a line of the issue register page is drawn as typed", file: sheets,
    from: 'page.drawText(printable(value), { x: 35, y, size, font, color: rgb(0.16, 0.19, 0.21) });', to: 'page.drawText(value, { x: 35, y, size, font, color: rgb(0.16, 0.19, 0.21) });' },
  { name: "the sign-off note is drawn as typed", file: sheets,
    from: 'page.drawText(printable(signOffText), {', to: 'page.drawText(signOffText, {' },
  { name: "a row name of the material snapshot is drawn as typed", file: sheets,
    from: 'page.drawText(printable(`${i + 1}. ${r.name.slice(0, 86)}`),', to: 'page.drawText(`${i + 1}. ${r.name.slice(0, 86)}`,' },
  { name: "the physical design key of the material snapshot is drawn as typed", file: sheets,
    from: 'page.drawText(printable(`Physical design key: ${r.id}`),', to: 'page.drawText(`Physical design key: ${r.id}`,' },
  { name: "a callout's text is measured and drawn as given", file: sheets,
    from: 'const size = t.size * mm, value = printable(t.text);', to: 'const size = t.size * mm, value = t.text;' },
  // the stamp of a recreated issued sheet
  { name: "the revision stamp of a recreated issued sheet is measured and drawn as typed", file: issued,
    from: 'const label = printable(`${status} | Rev ${issue.designRevision} | issued ${date} | Recreated from saved issue`);', to: 'const label = `${status} | Rev ${issue.designRevision} | issued ${date} | Recreated from saved issue`;' },
  { name: "the line naming the revision that replaced it is measured and drawn as typed", file: issued,
    from: 'const replacement = printable(`Superseded by Rev', to: 'const replacement = (`Superseded by Rev' },
  { name: "the sign-off line of a recreated issued sheet is measured and drawn as typed", file: issued,
    from: 'const signOff = printable(issue.signOff', to: 'const signOff = (issue.signOff' },
];

function runSuites() {
  // The TAP reporter is plain ASCII: "not ok N - name" for a failing test, "# pass N" and "# fail N" for the totals.
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", ...suites], { cwd: root, encoding: "utf8" });
  const out = `${r.stdout}\n${r.stderr}`;
  const failed = [...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((m) => m[1]).filter((name) => MINE.test(name));
  const pass = Number((out.match(/^# pass (\d+)/m) ?? [])[1] ?? NaN);
  const fail = Number((out.match(/^# fail (\d+)/m) ?? [])[1] ?? NaN);
  return { pass, fail, failed: [...new Set(failed)] };
}

const baseline = runSuites();
console.log(`baseline: pass ${baseline.pass}, fail ${baseline.fail}`);
if (baseline.fail !== 0) throw new Error("the suite must be green before the red runs");
const results = [];
let allRed = true;
for (const m of mutations) {
  const file = path.join(root, m.file);
  const original = fs.readFileSync(file);
  const text = original.toString("utf8");
  if (!Buffer.from(text, "utf8").equals(original)) throw new Error(`${m.file} does not round-trip as UTF-8`);
  const count = text.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  try {
    fs.writeFileSync(file, text.replace(m.from, () => m.to));
    const run = runSuites();
    results.push({ mutation: m.name, file: m.file, ...run });
    console.log(`${run.failed.length > 0 ? "RED  " : "GREEN (not caught!) "}${m.name}: ${run.failed.length} tests failing`);
    for (const f of run.failed) console.log(`      - ${f.slice(0, 150)}`);
    if (run.failed.length === 0) allRed = false;
  } finally {
    fs.writeFileSync(file, original);
  }
}
const after = runSuites();
console.log(`restored: pass ${after.pass}, fail ${after.fail}`);
const summary = { suites, baseline, mutations: results, restored: after, everyMutationCaught: allRed && after.fail === 0 };
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(summary, null, 2) + "\n");
if (!summary.everyMutationCaught) process.exit(1);
