// R-09 tick-prep red runs (wk-r3d, 2026-11-11). No source edit: two module rewrites served through a Playwright route (route-break.mjs) to the
// UNCHANGED design-measure journey, and the unchanged plan-trace harness's own --expect-red (an API-response route). Predictions: ../red/PREDICTIONS.md.
//   node r09-red-runs.mjs <base url> [--only=<break>,...]
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const browserDir = import.meta.dirname, packageDir = resolve(browserDir, ".."), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8131/";
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7).split(",");
const redDir = join(packageDir, "red"); mkdirSync(redDir, { recursive: true });
const rel = (p) => relative(repoRoot, p).replaceAll("\\", "/");
const hook = pathToFileURL(join(browserDir, "route-break.mjs")).href;
const SIZES = [{ name: "desktop-1280x800", key: "1280x800" }, { name: "tablet-834x1112", key: "834x1112" }];
const CORNER_STAGES = new Set(["V", "L", "W", "A", "F", "R"]);
const designFailures = (json) => Object.fromEntries(SIZES.map((s) => [s.name, json.checks.filter((c) => c.viewport === s.name && !c.pass).map((c) => `${c.design}:${c.stage}:${c.id}`)]));
const designCounts = (json) => Object.fromEntries(SIZES.map((s) => [s.name, json.checks.filter((c) => c.viewport === s.name).length]));
const split = (id) => { const [design, stage, ...rest] = id.split(":"); return { design, stage, id: rest.join(":") }; };

const PLAN = {
  "wrong-unit": { route: true, args: [join(browserDir, "r09-journey.mjs"), baseUrl, "--designs=house", "--tag=red-wrong-unit"], json: join(packageDir, "evidence-red-wrong-unit.json"), failures: designFailures, counts: designCounts,
    // The 2026-11-05 RED_PLAN for wrong-unit, unchanged.
    must: (key) => { const c = split(key); return (CORNER_STAGES.has(c.stage) && (c.id === "distance" || c.id === "distance-text")) || c.id === "distance-is-authored-height" || (c.stage === "S3" && c.id === "surface-distance"); } },
  "refusal-words-dropped": { route: true, args: [join(browserDir, "r09-journey.mjs"), baseUrl, "--tag=red-refusal-words-dropped"], json: join(packageDir, "evidence-red-refusal-words-dropped.json"), failures: designFailures, counts: designCounts,
    must: (key) => key === "reconstruction:P:measure-disabled-with-reason", exactCount: 1 },
  "scale-unverified": { route: false, args: [join(browserDir, "r09-plan-trace-derived.mjs"), baseUrl, "--expect-red"], json: join(packageDir, "r09-browser-red.json"),
    failures: (json) => Object.fromEntries((json.walks ?? json.runs).map((r) => [r.name, (r.steps ?? []).filter((s) => !s.pass).map((s) => s.id)])),
    counts: (json) => Object.fromEntries((json.walks ?? json.runs).map((r) => [r.name, (r.steps ?? []).length])),
    must: (id) => id === "distance-result-available-without-scale", exactCount: 1 },
};

const summary = [];
for (const [name, plan] of Object.entries(PLAN)) {
  if (only && !only.includes(name)) continue;
  rmSync(plan.json, { force: true });
  const out = join(redDir, `${name}-served.json`);
  const res = spawnSync("node", [...(plan.route ? ["--import", hook] : []), ...plan.args], { cwd: repoRoot, encoding: "utf8", timeout: 1_800_000, maxBuffer: 1 << 26,
    env: { ...process.env, ...(plan.route ? { XRAY_ROUTE_BREAK: name, XRAY_ROUTE_BREAK_OUT: out } : {}) } });
  const log = join(redDir, `${name}.log`);
  writeFileSync(log, `$ ${plan.route ? `XRAY_ROUTE_BREAK=${name} node --import route-break.mjs` : "node"} ${plan.args.map((a) => (/^[A-Za-z]:[\\/]/.test(a) ? rel(a) : a)).join(" ")}\nexit: ${res.status}\n\n${res.stdout}\n${res.stderr}`);
  const served = plan.route ? (existsSync(out) ? JSON.parse(readFileSync(out, "utf8")).served : {}) : null;
  const json = existsSync(plan.json) ? JSON.parse(readFileSync(plan.json, "utf8")) : null;
  const failures = json ? plan.failures(json) : {}, counts = json ? plan.counts(json) : {};
  const perSize = SIZES.map((s) => {
    const failed = failures[s.name] ?? [], mustFailed = failed.filter((id) => plan.must(id)), unpredicted = failed.filter((id) => !plan.must(id));
    const servedHere = plan.route ? served[s.key] ?? 0 : null;
    const injected = plan.route ? servedHere > 0 : json?.runs?.length > 0 || json?.walks?.length > 0;
    const exact = injected && mustFailed.length > 0 && unpredicted.length === 0 && (plan.exactCount ? mustFailed.length === plan.exactCount : true);
    return { size: s.name, served: servedHere, checksRun: counts[s.name] ?? null, failed, mustFailed, unpredicted, exact };
  });
  if (name === "wrong-unit" && json) {
    // Every check the 2026-11-05 predicate names must have failed (not only some of them).
    for (const p of perSize) { const named = json.checks.filter((c) => c.viewport === p.size && plan.must(`${c.design}:${c.stage}:${c.id}`)); p.mustTotal = named.length; p.mustStillGreen = named.filter((c) => c.pass).map((c) => `${c.design}:${c.stage}:${c.id}`); p.exact = p.exact && p.mustStillGreen.length === 0; }
  }
  const result = { break: name, injection: plan.route ? "route-served module rewrite (route-break.mjs)" : "the harness's own --expect-red (API response route)", served, perSize, red: perSize.every((p) => p.exact),
    harnessResult: json?.result ?? null, harnessFailure: json?.failure ?? null, log: rel(log), source: spawnSync("git", ["status", "--porcelain", "--", "src"], { cwd: repoRoot, encoding: "utf8" }).stdout.trim() || "(src clean)" };
  writeFileSync(join(redDir, `${name}.json`), JSON.stringify(result, null, 2) + "\n");
  summary.push(result);
  console.log(`${name}: ${result.red ? "RED AS PREDICTED" : "NOT AS PREDICTED"}; ${perSize.map((p) => `${p.size} served ${p.served}, failed ${p.failed.length} [${p.failed.slice(0, 12).join(", ")}], unpredicted ${p.unpredicted.length}`).join("; ")}`);
}
const summaryPath = join(redDir, "red-summary.json");
const previous = existsSync(summaryPath) ? JSON.parse(readFileSync(summaryPath, "utf8")) : [];
writeFileSync(summaryPath, JSON.stringify([...previous.filter((p) => !summary.some((s) => s.break === p.break)), ...summary], null, 2) + "\n");
process.exit(summary.every((s) => s.red) ? 0 : 1);
