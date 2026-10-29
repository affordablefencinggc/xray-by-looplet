// B-02: the header never says "Saved on this device" while a module record of the open project did not save.
// Real headless Chromium, fresh context, desktop 1280x800 and tablet 834x1112, real clicks.
//
//   node b02-module-save-status.mjs <base url> [--expect-red] [--viewport=desktop|tablet]
//
// The browser's own storage is filled to its quota for real (localStorage filler keys written until the browser refuses, as the Z-09 run
// did), then the demonstration design is loaded in Design: the design's write fails, the project record is untouched. The header must say
// "Not saved: needs attention (the design)". Then the filler is removed and the design is loaded again: the header must say "Saved on this
// device" again, and the design must be stored.
import assert from "node:assert/strict";
import { join } from "node:path";
import { chromium } from "playwright";
import { makeEvidence, shotWriter, finish, clean, selectedViewports, viewportFilter, bootPage } from "../../2026-10-27-lifecycle-lib/lib.mjs";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8126/";
const red = process.argv.includes("--expect-red");
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultPath = join(import.meta.dirname, `b02-module-save-status${red ? "-red" : ""}${vpSuffix}.json`);
const evidence = makeEvidence({ schema: "xray.b02.module-save-status/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/Studio.tsx", "src/studio/projectIdentity.ts", "src/studio/persistence/moduleSaveStatus.ts", "src/studio/architect/persistence.ts", "src/studio/bomPersistence.ts", "src/studio/fencingRecipePersistence.ts"] });
const shot = shotWriter({ packageDir, evidence, red });

const chip = async (page) => {
  const node = page.locator(".save-chip").first();
  return { label: clean(await node.innerText()).trim(), state: await node.getAttribute("data-save-state"), title: clean(await node.getAttribute("title")) };
};
async function openDesign(page) {
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
}
const designKeyState = (page) => page.evaluate(async () => {
  const { useStudio } = await import("/src/studio/store.ts");
  const raw = localStorage.getItem("xray:architect:v1:" + encodeURIComponent(useStudio.getState().job.id));
  return raw === null ? { stored: false } : { stored: true, walls: (JSON.parse(raw).walls ?? []).length, bytes: raw.length };
});

let browser = null;
try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of selectedViewports()) {
    const errors = [], found = {};
    const { context, page } = await bootPage(browser, vp, baseUrl, errors);
    found.start = await chip(page);
    assert.equal(found.start.label, "Saved on this device");
    await openDesign(page);
    found.designBefore = await designKeyState(page);
    const jobBefore = await page.evaluate(() => localStorage.getItem("xray:fencing-job:v2"));

    // ---- the browser's storage, full for real
    found.filled = await page.evaluate(() => {
      let n = 0, bytes = 0, step = 1 << 20;
      while (step >= 64) {
        try { localStorage.setItem("b02-filler-" + n, "x".repeat(step)); n += 1; bytes += step; } catch { step = step >> 1; }
      }
      return { keys: n, bytes };
    });
    assert.ok(found.filled.bytes > 1000000, "the browser refused more writes after about " + found.filled.bytes + " bytes");
    await page.getByRole("button", { name: "Load demonstration" }).click();
    await page.waitForTimeout(2500);
    found.designError = clean(await page.locator(".arch-error[role=alert]").allInnerTexts().then((t) => t.join(" | "))).replace(/\s+/g, " ").slice(0, 300);
    found.designAfterFailure = await designKeyState(page);
    found.jobUnchanged = (await page.evaluate(() => localStorage.getItem("xray:fencing-job:v2"))) === jobBefore;
    found.whileFull = await chip(page);
    await shot(page, vp.name, "01-design-not-saved-header-says-so.png", "storage full: the design did not save and the header says Not saved, naming the design");
    assert.match(found.designError, /Design was not saved: this browser's storage is full/, "the design says it was not saved");
    assert.deepEqual(found.designAfterFailure, found.designBefore, "the stored design is as it was");
    assert.equal(found.jobUnchanged, true, "the project record was not touched");
    assert.equal(found.whileFull.state, "error", "the header is not in the saved state (says: " + found.whileFull.label + ")");
    assert.equal(found.whileFull.label, "Not saved: needs attention (the design)");
    assert.match(found.whileFull.title, /The project record is saved, but the design was not: Design was not saved: this browser's storage is full/);

    // ---- room again: the same design is loaded and saved, and the header says Saved
    await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("b02-filler-")) localStorage.removeItem(k); });
    await page.locator(".arch-error[role=alert]").getByRole("button", { name: /Dismiss/ }).click().catch(() => {});
    await page.getByRole("button", { name: "Load demonstration" }).click();
    await page.waitForTimeout(2500);
    found.designAfterRecovery = await designKeyState(page);
    found.afterRecovery = await chip(page);
    await shot(page, vp.name, "02-design-saved-header-saved.png", "storage free again: the design saved and the header says Saved on this device");
    assert.equal(found.designAfterRecovery.stored, true, "the design is stored");
    assert.ok(found.designAfterRecovery.walls > 0, "the stored design has the demonstration walls");
    assert.equal(found.afterRecovery.label, "Saved on this device");
    await context.close();
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, found, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] " + JSON.stringify(found));
  }
  finish(evidence, resultPath, null);
} catch (error) { finish(evidence, resultPath, error); }
finally { if (browser) await browser.close(); }
if (red) { console.log(evidence.result === "FAIL" ? `B-02 red run failed as expected: ${evidence.failure}` : "B-02 red run PASSED: the build under test is not the broken one"); process.exitCode = evidence.result === "FAIL" ? 0 : 1; }
else if (evidence.result === "FAIL") { console.error("B-02 FAIL: " + evidence.failure); process.exitCode = 1; }
else console.log(`B-02 PASS: ${evidence.runs.length} viewports, ${evidence.screenshots.length} captures`);
process.exit(process.exitCode ?? 0);
