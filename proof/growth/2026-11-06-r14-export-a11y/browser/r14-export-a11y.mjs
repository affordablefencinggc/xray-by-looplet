// R-14 "Image/video export and accessibility": "Output is legible and controls support keyboard operation." (wk-r14, 2026-11-06)
// One run per viewport (desktop 1280x800, tablet 834x1112), real pointer and keyboard events in headless Chromium, every named check collected (none stops the run).
//   node r14-export-a11y.mjs <base url> [--only=render,export3d,sheet,site] [--viewport=desktop-1280x800|tablet-834x1112] [--tag=<name>]
// --tag names the output file (green by default); a deliberate source break is run with a tag such as red-render-extension and compared with the green run.
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { clean, makeRun, packageDir } from "./common.mjs";

const repoRoot = repoRootOf(import.meta.url);
const arg = (name) => process.argv.find((a) => a.startsWith("--" + name + "="))?.slice(name.length + 3);
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const only = (arg("only") ?? "render,export3d,sheet,site").split(",");
const tag = arg("tag") ?? "green";
const selected = viewports.filter((v) => !arg("viewport") || v.name === arg("viewport"));
const evidence = makeEvidence({ schema: "xray.r14.export-a11y/v1", baseUrl, mode: tag, repoRoot,
  sourcePaths: ["src/studio/RenderStudio.tsx", "src/studio/SiteImport.tsx", "src/studio/SourceBuildingViewer.tsx", "src/studio/SourceModelViewer.tsx", "src/studio/architect/Architect3D.tsx", "src/studio/architect/ArchitectSheets.tsx", "src/studio/architect/sheetImageExport.ts", "src/studio/architect/designImage.ts", "src/studio/orbitKeyboard.ts", "src/studio/assistant/renderTool.ts"] });
const shotBase = shotWriter({ packageDir, evidence, red: false });
const resultPath = join(packageDir, "browser", `r14-${tag}${arg("viewport") ? "-" + arg("viewport") : ""}.json`);

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of selected) {
    const errors = [], { run, check, group } = makeRun(vp.name, vp); run.observations = []; evidence.runs.push(run);
    const observe = (id, value, text) => run.observations.push({ id, value: clean(value), text: clean(text) });
    for (const name of only) {
      const errs = [];
      const { context, page } = await boot(browser, vp, baseUrl, errs);
      // A deliberate-break run keeps only its JSON: downloads go to a temporary folder and no captures are written.
      const outDir = tag === "green" ? join(packageDir, "exports", vp.name, name) : mkdtempSync(join(tmpdir(), "xray-r14-red-"));
      mkdirSync(outDir, { recursive: true });
      const shot = tag === "green" ? (p, file, text, locator) => shotBase(p, vp.name, name + "-" + file + ".png", text, locator) : async () => {};
      const ctx = { browser, baseUrl, page, context, vp, check, observe, group, shot, outDir, repoRoot, state: {} };
      const t0 = Date.now();
      try {
        const mod = await import("./" + { render: "render-journey", export3d: "export3d-journey", sheet: "sheet-journey", site: "site-journey" }[name] + ".mjs");
        await group(name, () => mod[{ render: "renderJourney", export3d: "export3dJourney", sheet: "sheetJourney", site: "siteJourney" }[name]](ctx));
      } finally { await context.close(); }
      for (const e of errs) run.checks.push({ id: name + ":browser-error", pass: false, text: clean(e).slice(0, 300) });
      run.checks.push({ id: name + ":no-browser-console-or-page-errors", pass: errs.length === 0, text: errs.length ? `${errs.length} error(s)` : "0 errors" });
      console.log(`${vp.name} ${name}: ${run.checks.filter((c) => c.id.startsWith(name.slice(0, 1))).length} checks so far, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
const all = evidence.runs.flatMap((r) => r.checks), failed = all.filter((c) => !c.pass);
evidence.result = failure ? "ERROR" : failed.length ? "CHECKS-FAILED" : "PASS";
evidence.summary = { total: all.length, failed: failed.length, byViewport: Object.fromEntries(evidence.runs.map((r) => [r.name, { total: r.checks.length, failed: r.checks.filter((c) => !c.pass).map((c) => c.id) }])) };
if (failure) evidence.failure = clean(failure.stack ?? String(failure));
evidence.finishedAt = new Date().toISOString();
writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
console.log(`${evidence.result}: ${all.length} checks, ${failed.length} failed (${resultPath})`);
for (const f of failed) console.log("  FAIL", f.id, "-", f.text.slice(0, 200));
process.exit(evidence.result === "PASS" ? 0 : 1);
