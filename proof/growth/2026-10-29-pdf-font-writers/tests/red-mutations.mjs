// PDF font in the other writers, red runs: break one thing at a time, run the suites that carry the tests, record which tests go red, restore the file.
// Usage: node proof/growth/2026-10-29-pdf-font-writers/tests/red-mutations.mjs [out.json]
// Every mutation must match its target text exactly once and turn at least one test red. The files are put back from their own bytes afterwards.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const suites = [
  "src/studio/pricing/quotePdf.test.ts", "src/studio/pricing/quoteSeal.test.ts", "src/studio/industries/quantity-surveying/qsPackageExport.test.ts", "src/studio/industries/hvac/hvacSchedules.test.ts",
  "src/studio/architect/issuedDrawingPdf.test.ts", "src/studio/architect/sheetExport.test.ts",
];
const quote = "src/studio/pricing/quotePdf.ts", qs = "src/studio/industries/quantity-surveying/qsPackageExport.ts", hvac = "src/studio/industries/hvac/hvacSchedules.ts", issued = "src/studio/architect/issuedDrawingPdf.ts";
const fonts = "src/studio/architect/pdfFonts.ts";

const mutations = [
  // the quote PDF
  { name: "the quote prints every character outside ASCII as a question mark, as it did", file: quote,
    from: 'const lines = kit.wrap(text.replace(/\\s+/g, " ").trim(), size, width);', to: 'const lines = kit.wrap(text.replace(/\\s+/g, " ").trim().replace(/[^ -~]/g, "?"), size, width);' },
  { name: "a line break in a note is not turned into a space, so it prints as a question mark", file: quote,
    from: 'const lines = kit.wrap(text.replace(/\\s+/g, " ").trim(), size, width);', to: "const lines = kit.wrap(text, size, width);" },
  { name: "the quote does not finish its kits, so a tick reads back as a digit", file: quote,
    from: "  await regular.finish(); await bold.finish();\n  return pdf.save();", to: "  return pdf.save();" },
  // the cost-plan package PDF
  { name: "the package PDF prints a non-breaking space as it is, where it cannot be seen", file: qs,
    from: "kit.printable(char) === char && /[\\p{L}\\p{M}\\p{N}\\p{P}\\p{S}]/u.test(char)", to: "kit.printable(char) === char" },
  { name: "the package PDF encodes every character outside ASCII explicitly, so a macron is an escape again", file: qs,
    from: "(kit.printable(char) === char && /[\\p{L}\\p{M}\\p{N}\\p{P}\\p{S}]/u.test(char))", to: "false" },
  { name: "the package PDF does not double a backslash, so an escape cannot be told from text", file: qs,
    from: 'char === "\\\\" ? "\\\\\\\\"', to: 'char === "\\\\" ? "\\\\"' },
  { name: "the package PDF does not finish its kits, so a tick reads back as a digit", file: qs,
    from: "  await regular.finish(); await bold.finish();\n  return doc.save({ useObjectStreams: false, updateFieldAppearances: false });", to: "  return doc.save({ useObjectStreams: false, updateFieldAppearances: false });" },
  { name: "the package PDF font key has something random in it, so equal packages differ", file: qs,
    from: "key = `qs|${value.delivery.contentSha256}`", to: "key = `qs|${value.delivery.contentSha256}|${Math.random()}`" },
  // the HVAC package PDF
  { name: "the HVAC PDF prints every character outside ASCII as a question mark, as it did", file: hvac,
    from: "const printable = kit.printable(text);", to: 'const printable = text.replace(/[^ -~]/g, "?");' },
  { name: "the HVAC PDF does not finish its kit, so a tick reads back as a digit", file: hvac,
    from: "  await kit.finish();\n  return pdf.save();", to: "  return pdf.save();" },
  // the recreated issued sheet
  { name: "the sign-off line is back on the frame edge (8 mm up)", file: issued,
    from: "y: 10 * mm, size: 6.5", to: "y: 8 * mm, size: 6.5" },
  { name: "the sign-off line may run the full width, under the scale bar", file: issued,
    from: "page.getWidth() - 135 * mm", to: "page.getWidth() - 24 * mm" },
  // the font kit
  { name: "the kit takes the library only from a default export, so a CommonJS compile falls back to Helvetica", file: fonts,
    from: "doc.registerFontkit(fontkitModule.default ?? fontkitModule);", to: "doc.registerFontkit(fontkitModule.default!);" },
  { name: "the font file is looked for only in the working folder, not above it", file: fonts,
    from: "for (let up = 0; up < 8; up++, directory = dirname(directory)) {", to: "for (let up = 0; up < 1; up++, directory = dirname(directory)) {" },
];

function runSuites() {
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
