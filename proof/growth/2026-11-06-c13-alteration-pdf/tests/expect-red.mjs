// H0, "break the fix on purpose and watch the new test go red": puts ONE deliberate break at a time into the source, runs src/studio/architect/alterationSheetMarks.test.ts, records which tests failed, and puts the file back
// byte for byte (the SHA-256 of the restored file is compared with the one taken before). A break that no test notices is reported and fails the run.
//
//   node expect-red.mjs            writes red-mutations.json and red-mutations.txt next to this file
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const A = "src/studio/architect/";
const MARKS = A + "alterationSheetMarks.ts", EXPORT = A + "alterationIssueExport.ts", HISTORY = A + "AlterationIssueHistory.tsx";
const SUITE = A + "alterationSheetMarks.test.ts";
const BREAKS = [
  { file: MARKS, from: "const items = applyPlotStyles(primitives(model, sheet.levelId, sheet.view as View, denominator), model.plotStyles, denominator);", to: "const items = primitives(model, sheet.levelId, sheet.view as View, denominator);", what: "the declared plot styles are not applied to the sheet's marks" },
  { file: MARKS, from: "const at = (point: Point) => ({ x: ox + point[0] * s, y: oy - point[1] * s });", to: "const at = (point: Point) => ({ x: ox + point[0] * s, y: frame.y + frame.height / 2 + (point[1] - plan.centre[1]) * s });", what: "the sheet is drawn upside down (design y runs up the page)" },
  { file: MARKS, from: "let denominator = registered ?? STANDARD_SCALES[0];", to: "let denominator = STANDARD_SCALES[0];", what: "the sheet is fitted to the page whatever scale it registered" },
  { file: MARKS, from: "for (const item of plan.items) {", to: "for (const item of plan.items.filter((i) => i.kind === \"line\")) {", what: "only straight lines are drawn (no circles, arcs, filled paths or text)" },
  { file: MARKS, from: "const thickness = item.weightMm !== undefined ? item.weightMm * MM : Math.max(0.18, Math.min(0.9, (item.width ?? 10) * s));", to: "const thickness = Math.max(0.18, Math.min(0.9, (item.width ?? 10) * s));", what: "a declared weight is clamped to the scale-derived band" },
  { file: MARKS, from: "if (!item.center || !value) continue;", to: "continue;", what: "no text is drawn" },
  { file: MARKS, from: "const where = at(item.center);\n      page.drawText(value, { x: where.x - font.widthOfTextAtSize(value, size) / 2,", to: "const where = at(item.center);\n      page.drawText(value, { x: where.x,", what: "text is started at its point instead of centred on it" },
  { file: MARKS, from: "const ox = frame.x + frame.width / 2 - plan.centre[0] * s;", to: "const ox = frame.x - plan.centre[0] * s;", what: "the drawing is not centred in its frame (its middle stands on the frame's left edge)" },
  { file: MARKS, from: "scale: { denominator, registered, registeredText: sheet.scale, changed: registered !== denominator, fits: fit.fits },", to: "scale: { denominator, registered, registeredText: sheet.scale, changed: false, fits: fit.fits },", what: "a changed scale is reported as unchanged (no note, no cover entry)" },
  { file: MARKS, from: "extentMm[0] / denominator <= areaMm[0] && extentMm[1] / denominator <= areaMm[1]", to: "extentMm[0] / denominator < areaMm[0] && extentMm[1] / denominator < areaMm[1]", what: "a drawing exactly the size of the frame is said not to fit" },
  { file: MARKS, from: "if (start > 0 && fitsAt(start)) return { denominator: start, fits: true };", to: "if (false) return { denominator: start, fits: true };", what: "the registered scale is never kept (the first standard scale that fits is taken)" },
  { file: MARKS, from: "const match = /^\\s*1\\s*:\\s*(\\d+(?:\\.\\d+)?)\\s*$/.exec(text);", to: "const match = /^\\s*\\d\\s*:\\s*(\\d+(?:\\.\\d+)?)\\s*$/.exec(text);", what: "a ratio such as 2:1 is read as a scale of 1:1" },
  { file: MARKS, from: "if (!scale.changed && scale.fits) return null;", to: "if (!scale.changed) return null;", what: "a drawing larger than the sheet at its own registered scale is not said so" },
  { file: MARKS, from: "let denominator = registered ?? STANDARD_SCALES[0];", to: "let denominator = registered ?? 100;", what: "a scale that is not a ratio starts at 1:100 instead of taking the largest scale that fits" },
  { file: MARKS, from: "const next = STANDARD_SCALES.find((denominator) => denominator > start && fitsAt(denominator));", to: "const next = STANDARD_SCALES.findLast((denominator) => denominator > start && fitsAt(denominator));", what: "the largest standard scale that fits is taken instead of the smallest above the registered one" },
  { file: EXPORT, from: "if (declaredStyles.length) doc.setKeywords(declaredStyles);", to: "if (declaredStyles.length > 99) doc.setKeywords(declaredStyles);", what: "the declared styles are not written into the PDF keywords" },
  { file: EXPORT, from: "if (note) {", to: "if (note && false) {", what: "the title block says nothing when the scale drawn is not the scale registered" },
  { file: EXPORT, from: "cover.drawText(safe(scaleCell(plans[i]?.scale, sheet.scale)), { x: regCols[3], y: cursorY, size: 9, font });", to: "cover.drawText(safe(sheet.scale), { x: regCols[3], y: cursorY, size: 9, font });", what: "the cover register lists the registered scale only" },
  { file: EXPORT, from: "const drawnScale = plan?.scale.changed ? `1:${plan.scale.denominator}` : sheet.scale;", to: "const drawnScale = sheet.scale;", what: "the title block states the registered scale even when the sheet is drawn at another" },
  { file: HISTORY, from: "mounted.current = true; // armed again when a hidden tree is shown", to: "", what: "the issue history's mounted ref is not armed again when React shows a hidden tree" },
];

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const results = [];
let uncaught = 0;
for (const b of BREAKS) {
  const path = join(repoRoot, b.file), bytes = readFileSync(path), before = sha(bytes), text = bytes.toString("utf8");
  const count = text.split(b.from).length - 1;
  if (count !== 1) throw new Error(`${b.what}: the break must match exactly once in ${b.file}, found ${count}`);
  let output = "";
  try {
    writeFileSync(path, text.replace(b.from, () => b.to));
    const run = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "--test", SUITE], { cwd: repoRoot, encoding: "utf8", timeout: 240000 });
    output = (run.stdout ?? "") + (run.stderr ?? "");
    const failed = [...output.matchAll(/^\u2716 (.+?) \(\d[\d.]*ms\)$/gm)].map((m) => m[1]).filter((name, i, all) => all.indexOf(name) === i);
    const tests = Number(/^\u2139 tests (\d+)/m.exec(output)?.[1] ?? NaN), failures = Number(/^\u2139 fail (\d+)/m.exec(output)?.[1] ?? NaN);
    results.push({ what: b.what, file: b.file, exit: run.status, tests, failures, failed });
    if (run.status === 0 || !failed.length) uncaught++;
    console.log(`${run.status !== 0 && failed.length ? "RED  " : "GREEN (not caught!) "}${b.what}: ${failures}/${tests} tests failed`);
    for (const name of failed) console.log(`       - ${name.slice(0, 150)}`);
  } finally {
    writeFileSync(path, bytes);
    if (sha(readFileSync(path)) !== before) throw new Error(`${b.file} was not restored byte for byte`);
  }
}
writeFileSync(join(import.meta.dirname, "red-mutations.json"), JSON.stringify({ suite: SUITE, mutations: results, uncaught }, null, 2) + "\n");
console.log(uncaught ? `${uncaught} break(s) NOT caught` : `all ${BREAKS.length} breaks were caught; every file restored byte for byte`);
process.exitCode = uncaught ? 1 : 0;
