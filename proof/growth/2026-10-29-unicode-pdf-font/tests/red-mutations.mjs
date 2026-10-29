// Unicode PDF font red runs: break one thing at a time, run the suites that carry the font tests, record which tests go red, restore the file.
// Usage: node proof/growth/2026-10-29-unicode-pdf-font/tests/red-mutations.mjs [out.json]
// Every mutation must match its target text exactly once and turn at least one test red. The files are put back from their own bytes afterwards.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const dir = "src/studio/architect/";
const suites = ["sheetExport", "issueSet", "issueSignOff", "issuedDrawingPdf"].map((name) => `${dir}${name}.test.ts`).concat("src/studio/assistant/exportTools.test.ts");
const fonts = dir + "pdfFonts.ts", rule = dir + "pdfText.ts", table = dir + "pdfCoverage.ts", sheets = dir + "sheets.ts", issued = dir + "issuedDrawingPdf.ts";
const NL = String.fromCharCode(10);

const mutations = [
  // the fonts and the kit
  { name: "a character Liberation Sans lacks is drawn in Liberation Sans anyway, so ZapfDingbats is never used", file: fonts,
    from: "(code) => (inLiberation(code) ? main : secondary())", to: "(code) => main" },
  { name: "the Unicode path filters with the old Helvetica rule, so a macron is a question mark again", file: fonts,
    from: "return makeKit(main, printable, ", to: "return makeKit(main, printableWinAnsi, " },
  { name: "the ToUnicode table is not put on the ZapfDingbats font, so a tick reads back as the digit 3", file: fonts,
    from: 'doc.context.lookup(dingbats.ref, PDFDict).set(PDFName.of("ToUnicode"), table);', to: "void table;" },
  { name: "the table is made after the font is written (the mistake that loses the table at save)", file: fonts,
    from: `      const table = dingbatsToUnicode(doc, dingbats);${NL}      await dingbats.embed();`, to: `      await dingbats.embed();${NL}      const table = dingbatsToUnicode(doc, dingbats);` },
  { name: "the font subset keeps pdf-lib's own name (no tag), so every document's subset is named alike", file: fonts,
    from: '{ subset: true, customName: `${subsetTag(options.key ?? "")}+${bold ? "LiberationSans-Bold" : "LiberationSans"}` }', to: "{ subset: true }" },
  { name: "every document's subset gets the same tag", file: fonts,
    from: 'let rest = hash % 26 ** 6, tag = "";', to: 'let rest = 0, tag = "";' },
  { name: "wrap puts a word on the line whether or not it fits", file: fonts,
    from: "if (width(joined, size) <= maxWidth) { line = joined; continue; }", to: "{ line = joined; continue; }" },
  { name: "wrap drops the part of a word it breaks off", file: fonts,
    from: 'lines.push(rest.slice(0, keep).join(""));', to: "void keep;" },
  { name: "width counts only the first run of a string that is drawn in two fonts", file: fonts,
    from: "const width = (text: string, size: number) => runs(text).reduce(", to: "const width = (text: string, size: number) => runs(text).slice(0, 1).reduce(" },
  { name: "draw does not move on after a run, so a sign is drawn on top of the text after it", file: fonts,
    from: "at += run.font.widthOfTextAtSize(run.text, size);", to: "at += 0;" },
  { name: "a font that cannot be loaded stops the export instead of falling back to Helvetica", file: fonts,
    from: `  } catch {${NL}    const font`, to: `  } catch (error) {${NL}    if (error) throw error;${NL}    const font` },
  // the rule
  { name: "text is not composed first (a base letter and a combining accent stay two characters)", file: rule,
    from: `Array.from(text.normalize("NFC"), (character) => {${NL}  const code = character.codePointAt(0)!;${NL}  return inLiberation(code)`,
    to: `Array.from(text, (character) => {${NL}  const code = character.codePointAt(0)!;${NL}  return inLiberation(code)` },
  { name: "a character neither font has is kept, so the PDF would carry the missing-glyph box", file: rule,
    from: 'return inLiberation(code) || inDingbats(code) ? character : "?";', to: 'return inLiberation(code) || inDingbats(code) ? character : character;' },
  { name: "the signs only ZapfDingbats has are no longer kept", file: rule,
    from: 'return inLiberation(code) || inDingbats(code) ? character : "?";', to: 'return inLiberation(code) ? character : "?";' },
  { name: "the coverage table loses the Latin Extended-A letters (the macron vowels)", file: table,
    from: "[0xa0, 0x17f]", to: "[0xa0, 0xff]" },
  // the writers
  { name: "the sheet PDF does not finish its kit, so its ticks read back as digits", file: sheets,
    from: `  await kit.finish();${NL}  return doc.save();`, to: `  return doc.save();` },
  { name: "the issue-set PDF does not finish its kit", file: sheets,
    from: `  await kit.finish();${NL}  return out.save();`, to: `  return out.save();` },
  { name: "the sign-off note is drawn as one line, not wrapped", file: sheets,
    from: "kit.wrap(signOffText, 7, 525).forEach(", to: "[kit.printable(signOffText)].forEach(" },
  { name: "the material snapshot's font key has something random in it, so two exports of one design differ", file: sheets,
    from: "key: `snapshot|${p.id}|${p.revision}`", to: "key: `snapshot|${p.id}|${p.revision}|${Math.random()}`" },
  { name: "every sheet of a PDF is given the same font key, so the subsets share one name", file: sheets,
    from: "key: `drawing|${p.id}|${p.revision}|${p.sheetSet?.activeId ?? p.sheet.number}|${options.callouts?.length ?? 0}`", to: 'key: "drawing"' },
  { name: "the stamp of a recreated issued sheet is in the regular face", file: issued,
    from: "{ bold: true, key:", to: "{ key:" },
  { name: "the recreated issued sheet does not finish its kit", file: issued,
    from: `  await kit.finish();${NL}  return { bytes: await document.save()`, to: `  return { bytes: await document.save()` },
];

function runSuites() {
  // The TAP reporter is plain ASCII: "not ok N - name" for a failing test, "# pass N" and "# fail N" for the totals.
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", ...suites], { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  const out = `${r.stdout}\n${r.stderr}`;
  const failed = [...new Set([...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((m) => m[1]))];
  const pass = Number((out.match(/^# pass (\d+)/m) ?? [])[1] ?? NaN);
  const fail = Number((out.match(/^# fail (\d+)/m) ?? [])[1] ?? NaN);
  return { pass, fail, failed };
}

const baseline = runSuites();
console.log(`baseline: pass ${baseline.pass}, fail ${baseline.fail}`);
if (baseline.fail !== 0) throw new Error("the suites must be green before the red runs");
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
