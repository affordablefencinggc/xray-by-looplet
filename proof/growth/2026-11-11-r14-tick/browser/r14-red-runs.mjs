// R-14 tick-prep red runs (wk-r3d, 2026-11-11): each break in route-break.mjs is served to the UNCHANGED journeys through a Playwright route
// (no source edit). Predictions: ../red/PREDICTIONS.md, written before these runs. Result per break in ../red/<break>.json and ../red/red-summary.json.
//   node r14-red-runs.mjs <base url> [--only=<break>,...]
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

const exportA11yFailures = (json) => Object.fromEntries(json.runs.map((r) => [r.name, r.checks.filter((c) => !c.pass).map((c) => c.id)]));
const PLAN = {
  "arrows-do-nothing": {
    invocations: SIZES.map((s) => ({ size: s.name, args: [join(browserDir, "r14-keyboard-walk.mjs"), baseUrl, "--expect-red", `--viewport=${s.name}`], json: join(browserDir, `r14-keyboard-walk-red-${s.name}.json`) })),
    failures: (json) => Object.fromEntries(json.runs.map((r) => [r.name, r.walks.flatMap((w) => w.steps).filter((s) => !s.pass).map((s) => `${r.walks.find((w) => w.steps.some((x) => x === s))?.model ?? ""}:${s.id}`)])),
    must: (id) => /:arrow-left-pans$/.test(id) && /traced synthetic plan/.test(id), allowed: () => false,
  },
  "footer-lines-empty": {
    invocations: [{ size: "both", args: [join(browserDir, "r14-export-a11y.mjs"), baseUrl, "--only=export3d", "--tag=red-footer-lines-empty"], json: join(browserDir, "r14-red-footer-lines-empty.json") }],
    failures: exportA11yFailures, must: (id) => /^authored-in-visualise.*:footer-carries-text$/.test(id), allowed: () => false, mustAll: (id) => /^authored-in-visualise.*:footer-carries-text$/.test(id),
  },
  "render-extension-always-png": {
    invocations: [{ size: "both", args: [join(browserDir, "r14-export-a11y.mjs"), baseUrl, "--only=render", "--tag=red-render-extension-always-png"], json: join(browserDir, "r14-red-render-extension-always-png.json") }],
    failures: exportA11yFailures, must: (id) => id === "jpeg:file-name-matches-the-image-type" || id === "webp:file-name-matches-the-image-type", allowed: () => false, exactCount: 2,
  },
};

const summary = [];
for (const [name, plan] of Object.entries(PLAN)) {
  if (only && !only.includes(name)) continue;
  const served = {}, failures = {}, allChecks = {}, logs = [];
  for (const inv of plan.invocations) {
    rmSync(inv.json, { force: true });
    const out = join(redDir, `${name}-served${inv.size === "both" ? "" : "-" + inv.size}.json`);
    const res = spawnSync("node", ["--import", hook, ...inv.args], { cwd: repoRoot, encoding: "utf8", timeout: 1_200_000, maxBuffer: 1 << 26, env: { ...process.env, XRAY_ROUTE_BREAK: name, XRAY_ROUTE_BREAK_OUT: out } });
    const log = join(redDir, `${name}${inv.size === "both" ? "" : "-" + inv.size}.log`);
    writeFileSync(log, `$ XRAY_ROUTE_BREAK=${name} node --import route-break.mjs ${inv.args.map((a) => (a.includes(":\\") || a.includes(":/") ? rel(a) : a)).join(" ")}\nexit: ${res.status}\n\n${res.stdout}\n${res.stderr}`); logs.push(rel(log));
    const counts = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : { served: {} };
    for (const [k, v] of Object.entries(counts.served)) served[k] = (served[k] ?? 0) + v;
    const json = existsSync(inv.json) ? JSON.parse(readFileSync(inv.json, "utf8")) : null;
    if (json) for (const [vp, ids] of Object.entries(plan.failures(json))) failures[vp] = [...(failures[vp] ?? []), ...ids];
    if (json?.runs) for (const r of json.runs) allChecks[r.name] = (allChecks[r.name] ?? 0) + (r.checks?.length ?? r.walks?.flatMap((w) => w.steps).length ?? 0);
  }
  const perSize = SIZES.map((s) => {
    const failed = failures[s.name] ?? [], mustFailed = failed.filter((id) => plan.must(id)), unpredicted = failed.filter((id) => !plan.must(id) && !plan.allowed(id));
    const servedHere = served[s.key] ?? 0;
    const exact = servedHere > 0 && mustFailed.length > 0 && unpredicted.length === 0 && (plan.exactCount ? mustFailed.length === plan.exactCount : true);
    return { size: s.name, served: servedHere, checksRun: allChecks[s.name] ?? null, failed, mustFailed, unpredicted, exact };
  });
  const result = { break: name, served, perSize, red: perSize.every((p) => p.exact), logs, source: spawnSync("git", ["status", "--porcelain", "--", "src"], { cwd: repoRoot, encoding: "utf8" }).stdout.trim() || "(src clean)" };
  writeFileSync(join(redDir, `${name}.json`), JSON.stringify(result, null, 2) + "\n");
  summary.push(result);
  console.log(`${name}: ${result.red ? "RED AS PREDICTED" : "NOT AS PREDICTED"}; ${perSize.map((p) => `${p.size} served ${p.served}, failed ${p.failed.length} [${p.failed.join(", ")}], unpredicted ${p.unpredicted.length}`).join("; ")}`);
}
const summaryPath = join(redDir, "red-summary.json");
const previous = existsSync(summaryPath) ? JSON.parse(readFileSync(summaryPath, "utf8")) : [];
const merged = [...previous.filter((p) => !summary.some((s) => s.break === p.break)), ...summary];
writeFileSync(summaryPath, JSON.stringify(merged, null, 2) + "\n");
process.exit(summary.every((s) => s.red) ? 0 : 1);
