// Refusal wording, second pass, from the independent checker's re-walk 29 (proof/growth/2026-10-24-chrome-checklist/RESULTS.md): a thick stroked line was called a single line while looking
// like a band; "the scale was read" next to a Takeoff that says UNCALIBRATED; Takeoff and Design named as if they would make the model; a 0.3 grey wall blamed on "pale fills"; a 420 mm
// black wall not said to be too thick; the 2D lines promised for a scan; the same long message twice in Interactive 3D; and the intro describing a successful trace above a refusal.
// Synthetic fixtures (plan-styles D and G, and make-extra.mjs X1 to X4), desktop 1280x800 and tablet 834x1112, headless. Run against a build WITHOUT the change (--expect-red).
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
const outName = (red ? "message-v2-red" : "message-v2") + ".json";
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const styles = join(repoRoot, "proof", "growth", "2026-10-26-plan-styles", "fixture"), extra = join(packageDir, "fixture");
const cases = [
  { id: "D-thick-stroke", dir: styles, file: "Plan-Style-D-Thick-Stroke.pdf", has: [/even thick ones, count as single lines/, /A 1:100 scale was read/, /enter 1:100/, /measure with Run/, /makes no 3D model/, /Design > Architectural workspace/], outline: true },
  { id: "G-light-grey", dir: styles, file: "Plan-Style-G-Light-Grey-Fill.pdf", has: [/8 pale or tinted filled shapes/, /lighter than mid-grey/], outline: true },
  { id: "X1-black-thick", dir: extra, file: "Plan-Extra-X1-Black-Thick-Bands.pdf", has: [/8 dark filled shapes/, /None of the dark filled shapes is a band 60 to 400 mm thick/], hasNot: [/lighter than mid-grey/], outline: true },
  { id: "X2-grey-thick", dir: extra, file: "Plan-Extra-X2-Grey-Thick-Bands.pdf", has: [/8 dark filled shapes/, /None of the dark filled shapes is a band 60 to 400 mm thick/], hasNot: [/lighter than mid-grey/], outline: true },
  { id: "X3-picture-only", dir: extra, file: "Plan-Extra-X3-Picture-Only.pdf", has: [/scanned picture/], hasNot: [/scale was read/], outline: false },
  { id: "X4-text-only", dir: extra, file: "Plan-Extra-X4-Text-Only.pdf", has: [/no drawing lines or shapes/], hasNot: [/scale was read/], outline: false },
];
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.trace.message-v2/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "engine/python/xray/plan_trace_protocol.py", "src/studio/LiveWireframeViewer.tsx", "src/studio/planTraceGate.ts"]) ?? "" }, runs: [], screenshots: [] };

const count = (text, re) => (text.match(re) ?? []).length;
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
      await chooser.setFiles({ name: c.file, mimeType: "application/pdf", buffer: readFileSync(join(c.dir, c.file)) });
      await page.waitForTimeout(3500);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
      await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
      await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120_000 });
      await page.waitForTimeout(2000);
      await page.getByRole("button", { name: "Interactive 3D", exact: true }).click().catch(() => {}); await page.waitForTimeout(600);
      const text3d = await page.evaluate(() => document.querySelector("section.live-wireframe").innerText.replace(/\s+/g, " "));
      const bytes = await page.screenshot({ path: join(dir, `${c.id}.png`) });
      evidence.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${vp.name}/${c.id}.png`, label: `Interactive 3D view for ${c.id}`, bytes: bytes.length, sha256: sha(bytes) });
      await page.getByRole("button", { name: "2D source lines", exact: true }).click(); await page.waitForTimeout(800);
      const text2d = await page.evaluate(() => document.querySelector("section.live-wireframe").innerText.replace(/\s+/g, " "));

      const missing = c.has.filter(re => !re.test(text3d)).map(String), present = (c.hasNot ?? []).filter(re => re.test(text3d)).map(String);
      const once = count(text3d, /no walls were found/gi) === 1, once2d = count(text2d, /no walls were found/gi) === 1;
      const noIntro = !/Python scans calibrated sheets/.test(text3d);
      const promises2d = /2D source lines remain available/.test(text3d);
      const outlineOk = c.outline ? promises2d : !promises2d;
      const oldWording = /No calibrated plan sheet produced traceable wall geometry|Single lines, pale fills and walls thicker/.test(text3d + text2d);
      const pass = missing.length === 0 && present.length === 0 && once && once2d && noIntro && outlineOk && !oldWording;
      run.checks.push({ id: c.id, pass, missing, present, messageOnceIn3d: once, messageOnceIn2d: once2d, noSuccessIntro: noIntro, promises2dLines: promises2d, expectedPromise: c.outline, oldWording, text3d: text3d.slice(0, 900) });
      assert.deepEqual(missing, [], `${c.id}: wording present: ` + text3d.slice(0, 700));
      assert.deepEqual(present, [], `${c.id}: wording that must not appear`);
      assert.ok(once, `${c.id}: the reason shows once in Interactive 3D (found ${count(text3d, /no walls were found/gi)})`);
      assert.ok(once2d, `${c.id}: the reason shows once in the 2D view`);
      assert.ok(noIntro, `${c.id}: no description of a successful trace above a refusal`);
      assert.ok(outlineOk, `${c.id}: the 2D lines are promised only when the sheet has some (promised ${promises2d})`);
      assert.ok(!oldWording, `${c.id}: the old wording is gone`);
      assert.deepEqual(errors, [], "no page errors");
      await context.close();
    }
  }
} finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n");
  await browser.close();
}
console.log(`Message v2 ${evidence.mode} run passed at ${viewports.map(v => v.name).join(" and ")}.`);
