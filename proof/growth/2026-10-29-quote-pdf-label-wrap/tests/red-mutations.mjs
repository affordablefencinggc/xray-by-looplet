// Quote PDF long-label wrap, the fix broken on purpose: each mutation is applied alone to the committed quotePdf.ts, the two quote suites are run, the
// failing tests are recorded, and the file is put back byte for byte. A mutation must match its source exactly once.
//   node proof/growth/2026-10-29-quote-pdf-label-wrap/tests/red-mutations.mjs [out.json]
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const root = resolve(import.meta.dirname, "../../../..");
const out = process.argv[2] ?? join(import.meta.dirname, "..", "gates", "mutations.json");
const suites = ["src/studio/pricing/quoteSeal.test.ts", "src/studio/pricing/quotePdf.test.ts"];
const Q = "src/studio/pricing/quotePdf.ts";
const amount = "text(`${row.currency ?? group.currency} ${row.amount}`, cols[4].x, 9);";
const mutations = [
  { name: "no wrap: the label is drawn on one line (the defect as found)", file: Q,
    from: "const lines = regular.width(label, 9) <= room ? [label] : wrapText(regular, label, 9, room);", to: "const lines = [label];" },
  { name: "a label that fits is run through the wrapper too (white space would be rewritten in sealed PDFs)", file: Q,
    from: "const lines = regular.width(label, 9) <= room ? [label] : wrapText(regular, label, 9, room);", to: "const lines = wrapText(regular, label, 9, room);" },
  { name: "no 8 pt gap before the amount column", file: Q, from: "room = cols[4].x - x - 8;", to: "room = cols[4].x - x;" },
  { name: "the room is measured from the page margin, not from the item's indent", file: Q, from: "room = cols[4].x - x - 8;", to: "room = cols[4].x - PAGE.margin - 8;" },
  { name: "the amount is drawn on the label's last line", file: Q,
    from: `text(lines[0] ?? "", x, 9); ${amount}\n        for (const line of lines.slice(1)) { y -= 13; text(line, x, 9); }`,
    to: `text(lines[0] ?? "", x, 9);\n        for (const line of lines.slice(1)) { y -= 13; text(line, x, 9); }\n        ${amount}` },
  { name: "the extra lines are 12 pt apart instead of 13", file: Q, from: "for (const line of lines.slice(1)) { y -= 13; text(line, x, 9); }", to: "for (const line of lines.slice(1)) { y -= 12; text(line, x, 9); }" },
  { name: "the extra lines start at the page margin instead of the item's indent", file: Q, from: "for (const line of lines.slice(1)) { y -= 13; text(line, x, 9); }", to: "for (const line of lines.slice(1)) { y -= 13; text(line, PAGE.margin, 9); }" },
  { name: "the room for the extra lines is not reserved at a page end", file: Q, from: "ensure(14 + 13 * (lines.length - 1));", to: "ensure(14);" },
];
const run = () => {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", ...suites], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const text = r.stdout + r.stderr, failing = [...text.matchAll(/^not ok \d+ - (.+)$/gm)].map((m) => m[1].trim());
  const count = (k) => Number((text.match(new RegExp(`^# ${k} (\\d+)`, "m")) ?? [])[1] ?? NaN);
  return { tests: count("tests"), pass: count("pass"), fail: count("fail"), failing };
};
const baseline = run();
if (baseline.fail !== 0) throw Error(`the suites are not green before mutating: ${baseline.failing.join(" | ")}`);
const results = [];
for (const m of mutations) {
  const path = join(root, m.file), original = readFileSync(path);
  const text = original.toString("utf8"), hits = text.split(m.from).length - 1;
  if (hits !== 1) throw Error(`${m.name}: the source matches ${hits} times`);
  writeFileSync(path, text.replace(m.from, () => m.to));
  try { const r = run(); results.push({ ...m, red: r.fail > 0, failCount: r.fail, failingTests: r.failing }); console.log(`${r.fail > 0 ? "RED  " : "GREEN"} ${m.name}: ${r.fail} failing`); }
  finally { writeFileSync(path, original); }
  if (!readFileSync(path).equals(original)) throw Error(`${m.file} was not restored byte for byte`);
}
const after = run();
writeFileSync(out, JSON.stringify({ note: "Each mutation applied alone to the committed quotePdf.ts, the two quote suites run, the file restored byte for byte.", suites, baseline: { tests: baseline.tests, pass: baseline.pass },
  total: results.length, red: results.filter((r) => r.red).length, afterRestore: { tests: after.tests, pass: after.pass, fail: after.fail }, mutations: results }, null, 2) + "\n");
console.log(`${results.filter((r) => r.red).length} of ${results.length} mutations red; suites after restore: ${after.pass}/${after.tests}`);
