// C-13 red runs: break one thing at a time, run the parity suite, record which tests go red, restore the file.
// Usage: node proof/growth/2026-10-27-c13-plot-styles/tests/red-mutations.mjs [out.json]
// Every mutation must (a) match its target text exactly once and (b) turn at least one test red. The files are restored afterwards.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const arch = "src/studio/architect";
const suite = `${arch}/pdfStyleParity.test.ts`;

const mutations = [
  {
    name: "applyPlotStyles ignores the declared weight",
    file: `${arch}/plotStyles.ts`,
    from: "      next.weightMm = style.weightMm;\n      next.width = style.weightMm * scale;\n",
    to: "",
  },
  {
    name: "the legible-band clamp is put back over a declared weight",
    file: `${arch}/sheets.ts`,
    from: "thickness = item.weightMm !== undefined ? item.weightMm * mm : Math.max(0.18, Math.min(0.9, (item.width ?? 10) * s));",
    to: "thickness = Math.max(0.18, Math.min(0.9, item.weightMm !== undefined ? item.weightMm * mm : (item.width ?? 10) * s));",
  },
  {
    name: "viewportBox draws the raw marks and ignores the table",
    file: `${arch}/sheets.ts`,
    from: "applyPlotStyles(primitives(p, v.levelId, v.view), p.plotStyles, Number(v.scale))",
    to: "primitives(p, v.levelId, v.view)",
  },
  {
    name: "PDF text size drifts by 10 percent",
    drift: true,
    file: `${arch}/sheets.ts`,
    from: "const size = Math.max(5.5, (item.size ?? 150) * s),",
    to: "const size = Math.max(5.5, (item.size ?? 150) * s * 1.1),",
  },
  {
    name: "PDF filled-path and arc stroke width drifts by 50 percent",
    drift: true,
    file: `${arch}/sheets.ts`,
    from: "borderWidth: thickness / s,",
    to: "borderWidth: (thickness / s) * 1.5,",
  },
  {
    name: "PDF circle stroke width is halved",
    drift: true,
    file: `${arch}/sheets.ts`,
    from: "          borderWidth: thickness,\n          color: item.fill ? colour(item.fill) : undefined,\n        });\n      } else",
    to: "          borderWidth: thickness * 0.5,\n          color: item.fill ? colour(item.fill) : undefined,\n        });\n      } else",
  },
  {
    name: "a mark loses its role (the grid bubble)",
    file: `${arch}/drawing.ts`,
    from: '        fill: "#fffefa",\n        role: "grid",\n',
    to: '        fill: "#fffefa",\n',
  },
  {
    name: "a declared text colour is ignored",
    file: `${arch}/plotStyles.ts`,
    from: 'if (item.kind === "text") return style.colour ? { ...item, fill: style.colour } : item;',
    to: 'if (item.kind === "text") return item;',
  },
  {
    name: "the declared table is not written into the PDF",
    file: `${arch}/sheets.ts`,
    from: "  if (declaredStyles.length) doc.setKeywords(declaredStyles);\n",
    to: "",
  },
];

function runSuite(extraArgs = []) {
  // The TAP reporter is plain ASCII: "not ok N - name" for a failing test and "# pass N" / "# fail N" for the totals.
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", ...extraArgs, suite], { cwd: root, encoding: "utf8" });
  const out = `${r.stdout}\n${r.stderr}`;
  const failed = [...out.matchAll(/^not ok \d+ - (.+)$/gm)].map((m) => m[1]);
  const pass = Number((out.match(/^# pass (\d+)/m) ?? [])[1] ?? NaN);
  const fail = Number((out.match(/^# fail (\d+)/m) ?? [])[1] ?? NaN);
  return { pass, fail, failed: [...new Set(failed)] };
}

const results = [];
const baseline = runSuite();
console.log(`baseline: pass ${baseline.pass}, fail ${baseline.fail}`);
if (baseline.fail !== 0) throw new Error("the suite must be green before the red runs");
let allRed = true;
for (const m of mutations) {
  const file = path.join(root, m.file);
  const original = fs.readFileSync(file, "utf8");
  const count = original.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  try {
    fs.writeFileSync(file, original.replace(m.from, () => m.to));
    const run = runSuite();
    // The two tests that existed before this change compared straight lines only; do they see this drift?
    const old = m.drift ? runSuite(["--test-name-pattern=^(every line the screen draws|line weights do not collapse)"]) : null;
    results.push({ mutation: m.name, file: m.file, ...run, ...(old ? { originalLinesOnlyTests: { ran: old.pass + old.fail, failed: old.fail, sawTheDrift: old.fail > 0 } } : {}) });
    console.log(`${run.fail > 0 ? "RED " : "GREEN (not caught!)"} ${m.name}: ${run.fail} failing`);
    for (const f of run.failed) console.log(`      - ${f}`);
    if (old) console.log(`      the two original lines-only tests (ran ${old.pass + old.fail}): ${old.fail > 0 ? "FAILED, they see it" : "stayed GREEN, they could not see it"}`);
    if (run.fail === 0) allRed = false;
  } finally {
    fs.writeFileSync(file, original);
  }
}
const after = runSuite();
console.log(`restored: pass ${after.pass}, fail ${after.fail}`);
const summary = { baseline, mutations: results, restored: after, everyMutationCaught: allRed && after.fail === 0 };
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(summary, null, 2) + "\n");
if (!summary.everyMutationCaught) process.exit(1);
