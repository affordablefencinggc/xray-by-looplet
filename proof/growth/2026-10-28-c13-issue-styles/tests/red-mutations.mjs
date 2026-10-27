// C-13 review-fix red runs: break one thing at a time, run the two suites that carry the new tests, record which tests go red, restore the file.
// Usage: node proof/growth/2026-10-28-c13-issue-styles/tests/red-mutations.mjs [out.json]
// Every mutation must match its target text exactly once and turn at least one test red. The files are restored afterwards.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const arch = "src/studio/architect";
const suites = [`${arch}/pdfStyleParity.test.ts`, `${arch}/issuedDrawing.test.ts`];
const history = `${arch}/issueHistory.ts`, delta = `${arch}/revisionDelta.ts`, sheets = `${arch}/sheets.ts`, styles = `${arch}/plotStyles.ts`;

const mutations = [
  { name: "the snapshot stored with an issue leaves out the plot styles", file: history,
    from: "    ...(project.plotStyles ? { plotStyles: structuredClone(project.plotStyles) } : {}),\n", to: "" },
  { name: "the snapshot stored with an issue leaves out the free dimensions", file: history,
    from: "    ...(project.freeDimensions?.length ? { freeDimensions: structuredClone(project.freeDimensions) } : {}),\n", to: "" },
  { name: "the snapshot schema does not know the plot styles", file: history,
    from: "    plotStyles: plotStylesSchema.optional(),\n", to: "" },
  { name: "the drawing recreated from an issue drops the plot styles", file: delta,
    from: "      ...(issue.snapshot.plotStyles ? { plotStyles: structuredClone(issue.snapshot.plotStyles) } : {}),\n", to: "" },
  { name: "the drawing recreated from an issue drops the free dimensions", file: delta,
    from: "      ...(issue.snapshot.freeDimensions ? { freeDimensions: structuredClone(issue.snapshot.freeDimensions) } : {}),\n", to: "" },
  { name: "the issue-set PDF does not name the declared styles", file: sheets,
    from: "  if (declaredStyles.length) out.setKeywords(declaredStyles);\n", to: "" },
  { name: "a text style accepts a line weight beside its colour", file: styles,
    from: "const textStyle = z.object({ colour }).strict();", to: "const textStyle = z.object({ colour, weightMm: weightMm.optional() }).strict();" },
  { name: "the level role is never styled", file: styles,
    from: "const style: Entry | undefined = item.role ? styles[item.role] : undefined;", to: 'const style: Entry | undefined = item.role && item.role !== "level" ? styles[item.role] : undefined;' },
  { name: "the drawn role is never styled", file: styles,
    from: "const style: Entry | undefined = item.role ? styles[item.role] : undefined;", to: 'const style: Entry | undefined = item.role && item.role !== "drawn" ? styles[item.role] : undefined;' },
];

function runSuites() {
  // The TAP reporter is plain ASCII: "not ok N - name" for a failing test or a file that cannot be loaded, "# pass N" and "# fail N" for the totals.
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", ...suites], { cwd: root, encoding: "utf8" });
  const out = `${r.stdout}\n${r.stderr}`;
  const notOk = [...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((m) => m[1]);
  const failed = [...new Set(notOk.filter((name) => !/\.test\.ts$/.test(name)))];
  const fileFailed = notOk.some((name) => /\.test\.ts$/.test(name));
  const pass = Number((out.match(/^# pass (\d+)/m) ?? [])[1] ?? NaN);
  const fail = Number((out.match(/^# fail (\d+)/m) ?? [])[1] ?? NaN);
  return { pass, fail, failed, fileFailed };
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
    const caught = run.failed.length > 0 || run.fileFailed;
    results.push({ mutation: m.name, file: m.file, caught, ...run });
    console.log(`${caught ? "RED  " : "GREEN (not caught!) "}${m.name}: ${run.failed.length} tests failing`);
    for (const f of run.failed) console.log(`      - ${f.slice(0, 150)}`);
    if (!caught) allRed = false;
  } finally {
    fs.writeFileSync(file, original);
  }
}
const after = runSuites();
console.log(`restored: pass ${after.pass}, fail ${after.fail}`);
const summary = { suites, baseline, mutations: results, restored: after, everyMutationCaught: allRed && after.fail === 0 };
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(summary, null, 2) + "\n");
if (!summary.everyMutationCaught) process.exit(1);
