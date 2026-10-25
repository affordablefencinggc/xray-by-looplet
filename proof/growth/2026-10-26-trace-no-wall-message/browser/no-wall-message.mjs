// When the plan tracer reads the scale but finds no walls, the person used to see "No calibrated plan sheet produced traceable wall geometry", which names no cause and reads like a scale
// problem (the independent walk of drafting styles, proof/growth/2026-10-26-plan-styles). It must now say what the sheet does contain, which drawings are read, and what to do.
// Fixtures from the styles walk (synthetic, same house plan): D = walls as single thick stroked lines, G = walls as light-grey fills, A = solid fills (still builds).
// Desktop 1280x800 and tablet 834x1112, real clicks. Run against a build WITHOUT the change (--expect-red).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.find(a => a.startsWith("http")) ?? "http://127.0.0.1:8080/";
const red = process.argv.includes("--expect-red");
const outName = (red ? "no-wall-message-red" : "no-wall-message") + ".json";
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const fixtureDir = join(repoRoot, "proof", "growth", "2026-10-26-plan-styles", "fixture");
const cases = [
  { id: "D-thick-stroke", file: "Plan-Style-D-Thick-Stroke.pdf", builds: false, expect: [/8 stroked-line shapes/, /0 dark filled shapes/] },
  { id: "G-light-grey-fill", file: "Plan-Style-G-Light-Grey-Fill.pdf", builds: false, expect: [/8 pale or tinted filled shapes/, /0 stroked-line shapes/] },
  { id: "A-solid-fill", file: "Plan-Style-A-Solid-Fill.pdf", builds: true, expect: [] },
];
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.trace.no-wall-message/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "engine/python/xray/plan_trace_protocol.py"]) ?? "" }, runs: [], screenshots: [] };

const browser = await chromium.launch({ headless: true });
try {
  for (const vp of viewports) {
    const dir = join(packageDir, red ? "runs-red" : "runs", vp.name); mkdirSync(dir, { recursive: true });
    const run = { name: vp.name, checks: [] }; evidence.runs.push(run);
    for (const c of cases) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
      const page = await context.newPage(); page.setDefaultTimeout(90_000);
      const errors = []; page.on("pageerror", e => errors.push(e.message));
      await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await page.waitForTimeout(2000);
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
      await chooser.setFiles({ name: c.file, mimeType: "application/pdf", buffer: readFileSync(join(fixtureDir, c.file)) });
      await page.waitForTimeout(3500);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
      await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
      await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120_000 });
      await page.waitForTimeout(2000);
      const state = await page.evaluate(() => ({
        status: document.querySelector("section.live-wireframe")?.getAttribute("data-live-status"),
        canvas: !!document.querySelector("section.live-wireframe canvas"),
        text: [...document.querySelectorAll("section.live-wireframe .live-wireframe-notice, section.live-wireframe .live-wireframe-status")].map(e => e.textContent.replace(/\s+/g, " ").trim()).join(" || "),
      }));
      const bytes = await page.screenshot({ path: join(dir, `${c.id}.png`) });
      evidence.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${vp.name}/${c.id}.png`, label: `Visualise for ${c.id}`, bytes: bytes.length, sha256: sha(bytes) });
      if (c.builds) {
        run.checks.push({ id: `${c.id}-still-builds`, pass: state.canvas && /8 wall runs/.test(state.text), canvas: state.canvas });
        assert.ok(state.canvas && /8 wall runs/.test(state.text), `${c.id}: a style that is read still builds: ` + JSON.stringify(state));
      } else {
        const named = c.expect.every(re => re.test(state.text));
        const explains = /dark filled bands 60 to 400 mm/.test(state.text) && /pairs of parallel lines/.test(state.text) && /Takeoff/.test(state.text);
        const oldWording = /No calibrated plan sheet produced traceable wall geometry/.test(state.text);
        run.checks.push({ id: `${c.id}-message-says-what-was-found-and-what-to-do`, pass: named && explains && !oldWording && !state.canvas, named, explains, oldWording, canvas: state.canvas, text: state.text.slice(0, 700) });
        assert.ok(!state.canvas, `${c.id}: no model is drawn`);
        assert.ok(named, `${c.id}: the message names what the sheet contains: ` + state.text.slice(0, 500));
        assert.ok(explains, `${c.id}: the message says which drawings are read and what to do instead`);
        assert.ok(!oldWording, `${c.id}: the old scale-sounding wording is gone`);
      }
      assert.deepEqual(errors, [], "no page errors");
      await context.close();
    }
  }
} finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n");
  await browser.close();
}
console.log(`No-wall message ${evidence.mode} run passed at ${viewports.map(v => v.name).join(" and ")}.`);
