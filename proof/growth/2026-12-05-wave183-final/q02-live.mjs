import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const browserDir = import.meta.dirname;
const packageDir = join(browserDir, "q02");
const repoRoot = resolve(browserDir, "..", "..", "..");
const resultPath = join(packageDir, "q02-live.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8125/";
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const clean = (t) => String(t ?? "").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };

const evidence = {
  schema: "xray.q02.smoke-all-screens/v1",
  baseUrl,
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]) },
  runs: [],
  coverage: [],
  contactSheets: [],
  screenshots: [],
  browserErrors: [],
  result: "RUNNING",
};

const tmp = mkdtempSync(join(tmpdir(), "xray-q02-wave183-"));
const svgPath = join(tmp, "synthetic-smoke-source.svg");
writeFileSync(svgPath, '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic smoke source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>');
const REQUIRED = ["Drawings", "Takeoff", "Takeoff > Measure", "Design", "Visualise", "Estimate", "Checks"];
const MAIN = ["Drawings", "Takeoff", "Design", "Visualise", "Estimate", "Checks"];

mkdirSync(packageDir, { recursive: true });
try {
  for (const vp of viewports) {
    for (const mode of ["empty project", "drawing loaded"]) {
      const out = join(tmp, vp.name + "-" + mode.replace(/ /g, "-"));
      const args = ["scripts/smoke-all-screens.mjs", "--url", baseUrl, "--out", out, "--viewports", vp.width + "x" + vp.height, "--sheets"];
      if (mode === "drawing loaded") args.push("--drawing", svgPath);
      const started = Date.now();
      const run = spawnSync(process.execPath, args, { cwd: repoRoot, encoding: "utf8", maxBuffer: 1 << 26, timeout: 900_000 });
      const json = JSON.parse(readFileSync(join(out, "smoke-screens.json"), "utf8"));
      assert.equal(run.status, 0, vp.name + " " + mode + ": " + json.summary.problems.slice(0, 3).join(" | "));
      assert.equal(json.summary.ok, true);
      assert.ok(json.summary.screens >= 35, vp.name + " " + mode + ": screens visited " + json.summary.screens);
      const paths = new Set(json.screens.map((s) => s.path));
      for (const req of REQUIRED) assert.ok(paths.has(req), vp.name + " " + mode + ": visited " + req);
      assert.ok(json.screens.every((s) => s.bodyChars > 120 && s.problems.length === 0), "every screen shows content and has no problem");
      evidence.coverage.push({ viewport: vp.name, mode, screens: json.summary.screens, problems: json.summary.problems.length, seconds: Math.round((Date.now() - started) / 1000) });
      for (const file of readdirSync(join(out, "sheets"))) {
        const dest = join(packageDir, "runs", "sheets", mode.replace(/ /g, "-") + "-" + file);
        mkdirSync(dirname(dest), { recursive: true });
        copyFileSync(join(out, "sheets", file), dest);
        evidence.contactSheets.push({ file: "runs/sheets/" + mode.replace(/ /g, "-") + "-" + file, viewport: vp.name, mode, sha256: sha(readFileSync(dest)) });
      }
      if (mode === "empty project") {
        for (const screen of json.screens.filter((s) => MAIN.includes(s.path))) {
          const dest = join(packageDir, "runs", vp.name, "main-" + screen.path.toLowerCase() + ".png");
          mkdirSync(dirname(dest), { recursive: true });
          copyFileSync(join(out, screen.screenshot), dest);
          const bytes = readFileSync(dest);
          evidence.screenshots.push({ kind: "main tab " + screen.path, file: "runs/" + vp.name + "/main-" + screen.path.toLowerCase() + ".png", viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
        }
      }
      console.log("[" + vp.name + "] " + mode + ": " + json.summary.screens + " screens, 0 problems");
    }
    evidence.runs.push({ name: vp.name, viewport: vp, browserErrors: [] });
  }
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.log("Q-02 PASS: all screens smoked across desktop and tablet, empty and with drawing, 0 problems");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.error(evidence.failure);
  process.exitCode = 1;
}
