// Prints the numbers the README quotes, read from the evidence JSON in this folder (nothing is typed in by hand).
//   node summarize.mjs
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
const dir = import.meta.dirname;
const load = (name) => JSON.parse(readFileSync(join(dir, name), "utf8"));
const per = (e) => Object.fromEntries(e.runs.map((r) => [r.name, [e.checks.filter((c) => c.run === r.name && c.pass).length, e.checks.filter((c) => c.run === r.name).length]]));
for (const name of ["z09-limits.json", "z09-oversized-inputs.json"]) if (existsSync(join(dir, name))) {
  const e = load(name);
  console.log(`${name}: ${e.result} commit ${e.source.commit.slice(0, 9)} source.changes=${JSON.stringify(e.source.changes)} browserErrors=${e.browserErrors.length} defects=${e.defects?.length ?? "-"} captures=${e.screenshots.length}` + (e.checks ? ` checks ${JSON.stringify(per(e))}` : ""));
}
const files = readdirSync(dir).filter((f) => /^z09-rest.*\.json$/.test(f)).sort();
for (const f of files) {
  const e = load(f), tag = f.replace(/^z09-rest-?/, "").replace(/\.json$/, "") || "green-dev";
  if (e.mode.startsWith("red:")) {
    const v = e.redVerdict ?? {};
    console.log(`${f}: build=${e.build} ${e.result} exact=${v.exact} restored=${v.restored} expected=${JSON.stringify(v.expected)} failed=${JSON.stringify(v.failed)}${v.failedNotJudged?.length ? " timing-not-judged=" + JSON.stringify(v.failedNotJudged) : ""}`);
  } else {
    console.log(`${f}: build=${e.build} ${e.result} commit ${e.source.commit.slice(0, 9)} changes=${JSON.stringify(e.source.changes)} suites=${e.suites} checks ${JSON.stringify(per(e))} errors=${e.browserErrors.length} captures=${e.screenshots.length} harness=${e.harness.sha256.slice(0, 12)}`);
    for (const c of e.cases) {
      const t = c.tabMs ?? c.tabMs === 0 ? c.tabMs : "-";
      console.log(`   ${c.run.slice(0, 7)} ${c.id.padEnd(28)} ms=${String(c.ms ?? c.readMs ?? "-").padEnd(6)} tab=${String(t).padEnd(5)} longestTask=${String(c.longTasks?.maxMs ?? c.longTasksDuring?.maxMs ?? "-").padEnd(5)} storage=${c.storage?.diffLate ? (c.storage.diffRefusal.same && c.storage.diffLate.same ? "same" : "DIFF") : c.storageSame ?? (c.storage?.added !== undefined ? "+" + c.storage.added : "-")}`);
    }
    for (const o of e.observations) console.log(`   OBS ${o.run.slice(0, 7)} ${o.id}: ${o.text.slice(0, 260)}`);
  }
}
