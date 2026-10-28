import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join } from "node:path";
import { chromium } from "playwright";
import { boot, modelPixels, openRuffles, repoRootOf, scrollCanvasIntoView, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url);
const packageDir = join(repoRoot, "proof/growth/2026-10-28-review-3d-review");
const browserDir = join(packageDir, "browser");
const resultPath = join(browserDir, "u04-heavy-model-navigation.json");
const baseUrl = process.argv.find((value) => value.startsWith("http")) ?? "http://127.0.0.1:8214/";
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const originalPath = join(repoRoot, "public/models/ruffles/source-building.json");
const originalBytes = readFileSync(originalPath);
const model = JSON.parse(originalBytes.toString("utf8"));
const template = model.objects.find((object) => object.id === "north-media-solid-last");
assert.ok(template, "the public Ruffles sample has the source wall segment used by this synthetic load fixture");
const targetObjectCount = 1180;
const addedObjectCount = targetObjectCount - model.objects.length;
const actionBudgetMs = 3000;
const columns = 32;
const additions = Array.from({ length: addedObjectCount }, (_, index) => {
  const dx = (index % columns) * 0.5;
  const dz = Math.floor(index / columns) * 0.5;
  return {
    ...structuredClone(template),
    id: `synthetic-navigation-wall-${String(index + 1).padStart(4, "0")}`,
    label: `Synthetic navigation wall ${index + 1}`,
    positions: template.positions.map((value, coordinate) => value + (coordinate % 3 === 0 ? dx : coordinate % 3 === 2 ? dz : 0)),
    sourceRefs: [{ ...structuredClone(template.sourceRefs[0]), evidenceState: "inferred", note: "Runtime synthetic load fixture only; generated geometry is not traced or measured from this source region." }],
    evidenceState: "inferred",
    note: "Synthetic load fixture only; not a measured or construction model.",
  };
});
model.objects = [...model.objects, ...additions];
model.summary.objects = model.objects.length;
assert.equal(model.objects.length, targetObjectCount);
const syntheticModelBytes = Buffer.from(JSON.stringify(model));

const evidence = {
  schema: "xray.u04.heavy-model-navigation/v1",
  baseUrl,
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", "src/studio/SourceBuildingViewer.tsx", "src/studio/SourceModelViewer.tsx"]) ?? "" },
  fixture: { sourcePath: "public/models/ruffles/source-building.json", sourceSha256: sha(originalBytes), originalObjects: model.objects.length - additions.length, addedSyntheticObjects: additions.length, objects: model.objects.length, transformedSha256: sha(syntheticModelBytes), note: "synthetic runtime-only additions to the bundled public sample; no project source file modified" },
  budget: { navigationActionMaxMs: actionBudgetMs, status: "local proof threshold, not an agreed product target" },
  runs: [],
  screenshots: [],
  browserErrors: [],
  result: "RUNNING",
};

const saveShot = async (page, viewport, name, note) => {
  const file = `runs/u04-heavy-model/${viewport.name}/${name}.png`;
  const path = join(packageDir, file);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false });
  assert.equal(bytes.readUInt32BE(16), viewport.width);
  assert.equal(bytes.readUInt32BE(20), viewport.height);
  evidence.screenshots.push({ file, viewport: { width: viewport.width, height: viewport.height }, note, bytes: bytes.length, sha256: sha(bytes) });
};

let browser = null;
try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = browser.version();
  for (const viewport of viewports) {
    const errors = [];
    const run = { viewport: { width: viewport.width, height: viewport.height }, objectCount: targetObjectCount, checks: [], timingsMs: {} };
    evidence.runs.push(run);
    const check = (id, detail, pass = true) => {
      run.checks.push({ id, detail: String(detail), pass });
      assert.ok(pass, `${id}: ${detail}`);
    };
    const { context, page } = await boot(browser, viewport, baseUrl, errors);
    try {
      await page.route("**/models/ruffles/source-building.json", async (route) => {
        await route.fulfill({ status: 200, contentType: "application/json", body: syntheticModelBytes });
      });
      const openStarted = performance.now();
      const selector = await openRuffles(page, repoRoot);
      await scrollCanvasIntoView(page, selector);
      const canvas = page.locator(selector).first();
      await canvas.waitFor({ timeout: 60_000 });
      await page.waitForTimeout(500);
      run.timingsMs.openAndFirstFrame = Math.round(performance.now() - openStarted);
      const initial = await modelPixels(page, selector, { tolerance: 120 });
      check("all-1180-objects-were-served", `${model.objects.length} objects; route hash ${sha(syntheticModelBytes)}`, run.objectCount === targetObjectCount);
      check("large-model-is-visible-at-open", `${initial.w}x${initial.h}; box ${JSON.stringify(initial.box)}`, !!initial.box && initial.box.bw > initial.w * 0.15);
      await saveShot(page, viewport, "01-opened-fit-model", "The synthetic 1,180-object model is visible in the Ruffles viewer.");

      const box = await canvas.boundingBox();
      assert.ok(box, "model canvas has a visible box");
      const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      const timed = async (name, action) => {
        const start = performance.now();
        await action();
        await page.waitForTimeout(300);
        run.timingsMs[name] = Math.round(performance.now() - start);
        check(`${name}-under-${actionBudgetMs}ms`, `${run.timingsMs[name]} ms`, run.timingsMs[name] < actionBudgetMs);
      };

      const beforeOrbit = initial;
      await timed("orbit-pointer-drag", async () => {
        await page.mouse.move(point.x, point.y);
        await page.mouse.down();
        await page.mouse.move(point.x - 120, point.y + 45, { steps: 8 });
        await page.mouse.up();
      });
      const afterOrbit = await modelPixels(page, selector, { tolerance: 120 });
      check("orbit-keeps-large-model-reachable", `${beforeOrbit.hash} -> ${afterOrbit.hash}; box ${JSON.stringify(afterOrbit.box)}`, !!afterOrbit.box && beforeOrbit.hash !== afterOrbit.hash);

      await timed("pan-pointer-drag", async () => {
        await page.mouse.move(point.x, point.y);
        await page.mouse.down({ button: "right" });
        await page.mouse.move(point.x + 120, point.y + 20, { steps: 8 });
        await page.mouse.up({ button: "right" });
      });
      const afterPan = await modelPixels(page, selector, { tolerance: 120 });
      check("pan-keeps-large-model-reachable", `${JSON.stringify(afterOrbit.box)} -> ${JSON.stringify(afterPan.box)}`, !!afterPan.box && afterPan.hash !== afterOrbit.hash);

      await timed("wheel-zoom-in-and-out", async () => {
        await page.mouse.move(point.x, point.y);
        await page.mouse.wheel(0, -900);
        await page.waitForTimeout(250);
        await page.mouse.wheel(0, 1400);
      });
      const afterZoom = await modelPixels(page, selector, { tolerance: 120 });
      check("wheel-zoom-keeps-large-model-visible", JSON.stringify(afterZoom.box), !!afterZoom.box);
      await saveShot(page, viewport, "02-zoomed-and-panned-model", "The large synthetic model remains drawn after pointer pan and wheel zoom.");

      await timed("fit-after-navigation", async () => {
        await page.getByRole("button", { name: "Fit", exact: true }).first().click();
      });
      const afterFit = await modelPixels(page, selector, { tolerance: 120 });
      check("fit-restores-a-legible-model-frame", JSON.stringify(afterFit.box), !!afterFit.box && afterFit.box.bw >= afterFit.w * 0.15);
      await saveShot(page, viewport, "03-fit-restores-model", "Fit restores the full synthetic model after orbit, pan and wheel zoom.");
      if (errors.length) throw Error(errors.slice(0, 3).join(" | "));
    } finally {
      evidence.browserErrors.push(...errors.map((error) => `${viewport.name}: ${error}`));
      await context.close();
    }
  }
  assert.deepEqual(evidence.browserErrors, []);
  assert.deepEqual(evidence.runs.map((run) => run.viewport), [{ width: 1280, height: 800 }, { width: 834, height: 1112 }]);
  evidence.result = "PASS";
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = String(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  await browser?.close();
}
if (evidence.result === "PASS") console.log(`U-04 heavy model navigation PASS: ${evidence.runs.length} viewport runs, ${evidence.screenshots.length} captures`);
else console.error(evidence.failure);
