// Proves the allow-list is COMPLETE and no larger than needed, by the counts: the new suite is run once from a temporary copy in which the allow-list is never applied (the file is deleted afterwards), its offenders are
// read, and they are matched against the 23 sentences a person read on 2026-11-10 (proof/growth/2026-11-10-q09-jurisdiction-analysis/tests/classify-scan-rows.json) and against the real allow-list.
//   node reconcile-reviewed-sentences.mjs      writes reconcile-reviewed-sentences.json and prints the table
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const suite = join(root, "src", "studio", "wholeProductClaimGuard.test.ts"), tmp = join(root, "src", "studio", "zzReconcileTmp.test.ts");
const rows = JSON.parse(readFileSync(join(root, "proof/growth/2026-11-10-q09-jurisdiction-analysis/tests/classify-scan-rows.json"), "utf8")).rows;
const text = readFileSync(suite, "utf8");
const FROM = "const allowedFor = (hit: Hit) => ALLOWED.find((a) => a.file === hit.file && hit.sentence.includes(a.contains));";
if (text.split(FROM).length !== 2) throw new Error("the allow-list line was not found exactly once");
let offenders = [], realAllowed = [];
try {
  writeFileSync(tmp, text.replace(FROM, "const allowedFor = (hit: Hit) => undefined as (typeof ALLOWED)[number] | undefined;"));
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-name-pattern=Q-09 whole product: no source file", tmp], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 });
  offenders = [...(r.stdout + r.stderr).replace(/\x1b\[[0-9;]*m/g, "").matchAll(/^\s+\+\s+'([^']+)'/gm)].map((m) => m[1]);
} finally { if (existsSync(tmp)) rmSync(tmp); }
const allow = [...text.matchAll(/\{ file: "([^"]+)", contains: "([^"]+)", why: "([^"]+)" \}/g)].map((m) => ({ file: m[1], contains: m[2] }));
const IN_SCOPE = (f) => f.startsWith("src/") || f.startsWith("engine/python/xray/");
const norm = (s) => s.replace(/\s+/g, " ");
const out = rows.map((r) => {
  const hit = offenders.find((o) => o.startsWith(r.file + ":") && norm(r.sentence).includes(norm(o.slice(o.indexOf(": ", o.indexOf(":") + 1) + 2)).slice(-30)));
  const how = !IN_SCOPE(r.file) ? "out of scope (not product source: public/ static pages, catalogue, licence)" : hit ? "on the allow-list (the guard flags it with an empty allow-list)" : `accepted by a rule (${r.category === "exclusion" ? "exclusions list" : "negation in the sentence, comment lines joined"})`;
  return { file: r.file, line: r.line, category: r.category, how };
});
const extra = offenders.filter((o) => !rows.some((r) => o.startsWith(r.file + ":")));
const summary = { reviewedSentences: rows.length, offendersWithAnEmptyAllowList: offenders.length, realAllowListEntries: allow.length, byHandling: out.reduce((a, r) => { const k = r.how.split(" (")[0]; a[k] = (a[k] ?? 0) + 1; return a; }, {}), flaggedButNotAmongTheReviewed: extra.map((e) => e.slice(0, 160)) };
console.log(JSON.stringify(summary, null, 1));
for (const r of out) console.log(`${r.how.split(" (")[0].padEnd(34)} ${r.file}:${r.line} [${r.category}]`);
// every offender is on the real allow-list, and every allow-list entry is an offender: complete and minimal
const unmatchedOffenders = offenders.filter((o) => !allow.some((a) => o.startsWith(a.file + ":") && o.includes(a.contains.slice(0, 30))));
const unusedAllow = allow.filter((a) => !offenders.some((o) => o.startsWith(a.file + ":") && o.includes(a.contains.slice(0, 30))));
console.log(`offenders not covered by the real allow-list: ${unmatchedOffenders.length}; allow-list entries that match no offender: ${unusedAllow.length}`);
writeFileSync(join(import.meta.dirname, "reconcile-reviewed-sentences.json"), JSON.stringify({ schema: "xray.q09-reconcile/v1", summary, rows: out, offenders: offenders.map((o) => o.slice(0, 240)), unmatchedOffenders, unusedAllow }, null, 2) + "\n");
