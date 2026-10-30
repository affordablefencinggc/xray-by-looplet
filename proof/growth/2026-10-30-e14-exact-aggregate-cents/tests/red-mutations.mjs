// Codex A finding 14, the fix broken on purpose: each mutation is applied alone to the committed source, the cost control suite is run, the failing tests are
// recorded, and the file is put back byte for byte. A mutation must match its source exactly once.
//   node proof/growth/2026-10-30-e14-exact-aggregate-cents/tests/red-mutations.mjs [out.json]
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const root = resolve(import.meta.dirname, "../../../..");
const out = process.argv[2] ?? join(import.meta.dirname, "..", "gates", "mutations.json");
const suites = ["src/studio/pricing/costControl.test.ts"];
const K = "src/studio/pricing/costControl.ts";
const mutations = [
  { name: "the cost to date is held as a number again", file: K, from: "costToDate: toText(spent), costToDateMinor: spent,", to: "costToDate: toText(spent), costToDateMinor: Number(spent) as unknown as bigint," },
  { name: "the forecast final cost is held as a number again", file: K, from: "forecastFinal: toText(final), forecastFinalMinor: final,", to: "forecastFinal: toText(final), forecastFinalMinor: Number(final) as unknown as bigint," },
  { name: "the check rounds the cost to date through a number before comparing its text", file: K, from: "&& r.costToDate === toText(spent)", to: "&& r.costToDate === toText(BigInt(Number(spent)))" },
  { name: "the check compares the forecast copies with plain JSON", file: K, from: "&& exactJson(r.forecast) === exactJson(r.forecasts.at(-1) ?? null);", to: "&& JSON.stringify(r.forecast) === JSON.stringify(r.forecasts.at(-1) ?? null);" },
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
writeFileSync(out, JSON.stringify({ note: "Each mutation applied alone to the committed source, the cost control suite run, the file restored byte for byte.", suites, baseline: { tests: baseline.tests, pass: baseline.pass },
  total: results.length, red: results.filter((r) => r.red).length, afterRestore: { tests: after.tests, pass: after.pass, fail: after.fail }, mutations: results }, null, 2) + "\n");
console.log(`${results.filter((r) => r.red).length} of ${results.length} mutations red; suites after restore: ${after.pass}/${after.tests}`);
