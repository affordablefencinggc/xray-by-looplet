// Codex A finding 12, the fix broken on purpose: each mutation is applied alone to the committed source, the suites are run, the failing tests are
// recorded, and the file is put back byte for byte. A mutation must match its source exactly once.
//   node proof/growth/2026-10-30-e15-one-group-precision/tests/red-mutations.mjs [out.json]
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const root = resolve(import.meta.dirname, "../../../..");
const out = process.argv[2] ?? join(import.meta.dirname, "..", "gates", "mutations.json");
const suites = ["src/studio/pricing/estimateComposition.test.ts", "src/studio/pricing/preliminaries.test.ts", "src/studio/pricing/scenarios.test.ts", "src/studio/pricing/quoteSeal.test.ts"];
const C = "src/studio/pricing/estimateComposition.ts", P = "src/studio/pricing/preliminaries.ts", S = "src/studio/pricing/scenarios.ts";
const mutations = [
  { name: "the group key keeps the source's decimals again (the finding as reported)", file: C,
    from: "const key = JSON.stringify([currency, source.taxBasis, source.taxPercent]);", to: "const key = JSON.stringify([currency, source.taxBasis, source.taxPercent, decimals]);" },
  { name: "components are not carried up to the group's precision", file: C,
    from: "const up = (minor: bigint, from: number) => minor * 10n ** BigInt(decimals - from);\n  return {", to: "const up = (minor: bigint, _from: number) => minor;\n  return {" },
  { name: "the group is composed at the coarsest precision instead of the finest", file: C,
    from: "const decimals = Math.max(...entry.parts.map(p => p.component.toDecimals));", to: "const decimals = Math.min(...entry.parts.map(p => p.component.toDecimals));" },
  { name: "the independent check does not scale a component to its group", file: C,
    from: "const expected = own * 10n ** BigInt(group.decimals - c.toDecimals);", to: "const expected = own;" },
  { name: "the independent check accepts a component finer than its group", file: C,
    from: "c.toDecimals < 0 || c.toDecimals > group.decimals || ", to: "c.toDecimals < 0 || " },
  { name: "the independent check accepts an unconverted component whose precision is not its source's (defence in depth)", file: C,
    from: " || (c.rate === null && c.toDecimals !== c.fromDecimals)) return false;", to: ") return false;" },
  { name: "a percentage over lines of different precision falls back to nothing, as before", file: P,
    from: "bases.set(key, { minor: up(seen.minor, seen.decimals) + up(BigInt(line.escalatedMinor), line.decimals), decimals });",
    to: "bases.set(key, !bases.has(key) || seen.decimals === line.decimals ? { minor: seen.minor + BigInt(line.escalatedMinor), decimals: line.decimals } : { minor: 0n, decimals: 2 });" },
  { name: "a scenario row compares totals of different precision without carrying them up", file: S,
    from: "up = (t: ComposedGroup | undefined) => t ? t.totalMinor * 10 ** (decimals - t.decimals) : 0;", to: "up = (t: ComposedGroup | undefined) => t ? t.totalMinor : 0;" },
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
  writeFileSync(path, text.replace(m.from, m.to));
  try { const r = run(); results.push({ ...m, red: r.fail > 0, failCount: r.fail, failingTests: r.failing }); console.log(`${r.fail > 0 ? "RED  " : "GREEN"} ${m.name}: ${r.fail} failing`); }
  finally { writeFileSync(path, original); }
  if (!readFileSync(path).equals(original)) throw Error(`${m.file} was not restored byte for byte`);
}
const after = run();
writeFileSync(out, JSON.stringify({ note: "Each mutation applied alone to the committed source, the four suites run, the file restored byte for byte.", suites, baseline: { tests: baseline.tests, pass: baseline.pass },
  total: results.length, red: results.filter((r) => r.red).length, afterRestore: { tests: after.tests, pass: after.pass, fail: after.fail }, mutations: results }, null, 2) + "\n");
console.log(`${results.filter((r) => r.red).length} of ${results.length} mutations red; suites after restore: ${after.pass}/${after.tests}`);
